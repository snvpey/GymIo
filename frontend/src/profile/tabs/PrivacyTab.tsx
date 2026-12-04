import React, { useState } from "react";
import { ActivityIndicator, Pressable, Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/Button";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { StatusButton, useProcessStatus } from "@/components/motion/StatusButton";
import { useAuthStore } from "@/auth/useAuthStore";
import { BODY_DATA_CONSENT, privacyService } from "@/services/privacyService";
import { ApiError } from "@/services/apiClient";
import { UserProfile, userService } from "@/services/userService";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW, PROFILE_LABEL_GAP } from "../profileDesign";
import { PhysicalConstraintsCard } from "./PhysicalConstraintsCard";

// Health data & personalization match the Figma "Confidentialité" frame's two consent toggles;
// analytics/marketing are kept too since they're real, already-working consent types the Figma
// frame simply doesn't happen to show.
// BODY_DATA (KAN-106) is enforced server side: body measurement writes are refused without it.
const CONSENT_TYPES = [
  { type: BODY_DATA_CONSENT, labelKey: "privacy.consentTypeBodyData", descriptionKey: "privacy.consentTypeBodyDataDescription" },
  { type: "HEALTH_DATA", labelKey: "privacy.consentTypeHealthData", descriptionKey: "privacy.consentTypeHealthDataDescription" },
  { type: "PERSONALIZATION", labelKey: "privacy.consentTypePersonalization", descriptionKey: "privacy.consentTypePersonalizationDescription" },
  { type: "ANALYTICS", labelKey: "privacy.consentTypeAnalytics", descriptionKey: "privacy.consentTypeAnalyticsDescription" },
  { type: "MARKETING", labelKey: "privacy.consentTypeMarketing", descriptionKey: "privacy.consentTypeMarketingDescription" },
  // KAN-77: gates the separated AI training dataset (backend AiTrainingConsent.CONSENT_TYPE).
  { type: "AI_TRAINING", labelKey: "privacy.consentTypeAiTraining", descriptionKey: "privacy.consentTypeAiTrainingDescription" },
];

// GYM-128: grouped by purpose (what the data is for), no global "accept all".
const CONSENT_GROUPS: { titleKey: string; types: string[] }[] = [
  { titleKey: "privacy.groupHealth", types: [BODY_DATA_CONSENT, "HEALTH_DATA"] },
  { titleKey: "privacy.groupPersonalization", types: ["PERSONALIZATION", "AI_TRAINING"] },
  { titleKey: "privacy.groupImprovement", types: ["ANALYTICS", "MARKETING"] },
];

// PHYSICAL_CONSTRAINTS (KAN-76) is managed by PhysicalConstraintsCard, not a bare toggle: revoking it
// deletes data, so it needs its own confirmation. Listed here only for the consent history labels.
const HISTORY_ONLY_CONSENT_LABELS: Record<string, string> = {
  PHYSICAL_CONSTRAINTS: "privacy.consentTypePhysicalConstraints",
};

// The Figma "Formule" section (Formule actuelle / Vos avantages / Gestion & montée en gamme /
// Historique) mocks a paid Premium subscription with fake billing data. There is no payment
// backend on this branch (Stripe was intentionally removed), so per explicit product direction
// the section is kept structurally but shows the truthful free-tier state instead of the
// mockup's fabricated "Premium 79,99€ / Visa ****4821" content - no fake plan, no fake card.
const FREE_BENEFIT_KEYS = [
  "privacy.subscriptionBenefitTracking",
  "privacy.subscriptionBenefitStats",
  "privacy.subscriptionBenefitExport",
];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/** "Confidentialité" tab of the shared Profile hero+tabs screen (see ProfileHomeScreen). Ports the
 * former standalone ProfilePrivacyScreen's real consent/export/delete logic, plus a new read-only
 * "Formule" card matching the Figma subscription frame (see FREE_BENEFIT_KEYS comment above). The
 * Figma's separate "Communications" card (static "Actif" rows for Emails/Notifications) is not
 * reproduced: it would just be a second, fake representation of the same MARKETING consent already
 * shown as a real toggle above - one honest source of truth beats a decorative duplicate. */
export function PrivacyTab({ profile: _profile }: { profile: UserProfile }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const logout = useAuthStore((state) => state.logout);
  // Google/Apple accounts have no password known to the user: they confirm with "SUPPRIMER".
  const socialLogin = useAuthStore((state) => state.user?.socialLogin ?? false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [password, setPassword] = useState("");

  const consentsQuery = useQuery({ queryKey: ["privacy-consents"], queryFn: privacyService.getConsents });

  const updateConsentMutation = useMutation({
    mutationFn: ({ type, granted }: { type: string; granted: boolean }) => privacyService.updateConsent(type, granted),
    onSuccess: (_consent, { type, granted }) => {
      queryClient.invalidateQueries({ queryKey: ["privacy-consents"] });
      setShowSuccess(true);
      if (type === BODY_DATA_CONSENT && !granted) {
        askAboutExistingBodyData();
      }
    },
  });

  const deleteBodyDataMutation = useMutation({
    mutationFn: userService.deleteAllBodyMeasurements,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      setShowSuccess(true);
    },
    onError: () => showAlert(t("privacy.bodyDataDeleteError")),
  });

  // Revoking BODY_DATA only blocks new entries: what is already stored is kept unless the user
  // explicitly chooses to erase it here (no silent deletion, KAN-106).
  const askAboutExistingBodyData = () => {
    showAlert(t("privacy.bodyDataRevokedTitle"), t("privacy.bodyDataRevokedMessage"), [
      { text: t("privacy.bodyDataKeep"), style: "cancel" },
      { text: t("privacy.bodyDataDelete"), style: "destructive", onPress: () => deleteBodyDataMutation.mutate() },
    ]);
  };

  const exportMutation = useMutation({
    mutationFn: privacyService.exportData,
    onSuccess: (data) => {
      Share.share({ message: JSON.stringify(data, null, 2) });
    },
    onError: () => {
      showAlert(t("privacy.exportError"));
    },
  });

  const [exportedAt, setExportedAt] = useState(0);
  const exportStatus = useProcessStatus({ ...exportMutation, submittedAt: exportedAt });

  const deleteAccountMutation = useMutation({
    mutationFn: () => privacyService.deleteAccount(password, socialLogin),
    onSuccess: () => logout(),
    onError: (error: unknown) => {
      const message =
        error instanceof ApiError && error.problem.status === 401
          ? t(socialLogin ? "profile.deleteAccountErrorInvalidConfirmation" : "profile.deleteAccountErrorInvalidPassword")
          : t("profile.deleteAccountErrorGeneric");
      showAlert(message);
    },
  });

  if (consentsQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }

  const grantedByType = new Map(consentsQuery.data?.map((consent) => [consent.consentType, consent.granted]));

  return (
    <View style={styles.container}>
      <FadeSlideIn index={0}>
        <Text style={[styles.introTitle, { color: tokens.textPrimary }]}>{t("privacy.introTitle")}</Text>
        <Text style={[styles.introDescription, { color: tokens.textSecondary }]}>{t("privacy.introDescription")}</Text>
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("privacy.consentsTitle")}</Text>
        {/* GYM-128: consents grouped by purpose, each row says in words whether it is on, and
            shows its own saving state - never color or the checkmark animation alone. */}
        {CONSENT_GROUPS.map((group) => (
        <View key={group.titleKey} style={styles.consentGroup}>
        <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{t(group.titleKey)}</Text>
        <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
          {group.types.map((type) => CONSENT_TYPES.find((c) => c.type === type)!).map((consent, index) => (
            <View key={consent.type}>
              {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
              <View style={styles.consentRow}>
                <View style={styles.consentTextColumn}>
                  <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t(consent.labelKey)}</Text>
                  <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t(consent.descriptionKey)}</Text>
                  <Text
                    style={{ color: tokens.textPrimary, fontSize: 12, fontWeight: "600", marginTop: 2 }}
                    accessibilityLiveRegion="polite">
                    {updateConsentMutation.isPending && updateConsentMutation.variables?.type === consent.type
                      ? t("common.saving")
                      : (grantedByType.get(consent.type) ?? false)
                        ? t("privacy.consentOn")
                        : t("privacy.consentOff")}
                  </Text>
                </View>
                <Switch
                  value={grantedByType.get(consent.type) ?? false}
                  onValueChange={(granted) => updateConsentMutation.mutate({ type: consent.type, granted })}
                  // Only the "on" track color was ever set, leaving the thumb at its OS default -
                  // on the dark theme, that default light thumb sits on the near-white "on" track
                  // (tokens.accent) with almost no contrast ("noir et blanc on voit pas bien").
                  // onAccent is already the app's "readable against accent" token pair, so it's
                  // the right thumb color whenever the track is the accent color, in either theme.
                  trackColor={{ false: tokens.surfaceSecondary, true: tokens.accent }}
                  thumbColor={(grantedByType.get(consent.type) ?? false) ? tokens.onAccent : tokens.surface}
                  accessibilityLabel={t(consent.labelKey)}
                />
              </View>
            </View>
          ))}
        </View>
        </View>
        ))}
      </FadeSlideIn>

      <FadeSlideIn index={2}>
        <PhysicalConstraintsCard />
      </FadeSlideIn>

      <FadeSlideIn index={3}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("privacy.subscriptionTitle")}</Text>
        <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
          <View style={styles.subscriptionPlanRow}>
            <View style={styles.consentTextColumn}>
              <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t("privacy.subscriptionCurrentPlanTitle")}</Text>
              <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("privacy.subscriptionCurrentPlanDescription")}</Text>
            </View>
            <View style={[styles.planBadge, { backgroundColor: tokens.accent }]}>
              <Text style={[styles.planBadgeText, { color: tokens.onAccent }]}>{t("privacy.subscriptionCurrentPlanName")}</Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "600", marginBottom: spacing.xs }}>
            {t("privacy.subscriptionBenefitsTitle")}
          </Text>
          {FREE_BENEFIT_KEYS.map((key) => (
            <View key={key} style={styles.benefitRow}>
              <Ionicons name="checkmark-circle" size={16} color="#23845b" />
              <Text style={{ color: tokens.textSecondary, fontSize: 13, flex: 1 }}>{t(key)}</Text>
            </View>
          ))}
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t("privacy.subscriptionManageTitle")}</Text>
          <Text style={{ color: tokens.textSecondary, fontSize: 12, marginTop: PROFILE_LABEL_GAP }}>{t("privacy.subscriptionManageDescription")}</Text>
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t("privacy.subscriptionHistoryTitle")}</Text>
          <Text style={{ color: tokens.textSecondary, fontSize: 12, marginTop: PROFILE_LABEL_GAP }}>{t("privacy.subscriptionHistoryEmpty")}</Text>
        </View>
      </FadeSlideIn>

      <FadeSlideIn index={4}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("privacy.dataManagementTitle")}</Text>
        <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
          <View style={styles.dataRow}>
            <View style={styles.consentTextColumn}>
              <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t("privacy.exportTitle")}</Text>
              <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("privacy.exportDescription")}</Text>
            </View>
            {/* Compact pill (a full-width Button wrapped "Exporter mes données" on two lines), now a
                multi-state badge: Exporter → Préparation (spinner) → Prêt (check) or error. */}
            <StatusButton
              variant="secondary"
              status={exportStatus}
              icon="download-outline"
              label={t("privacy.exportAction")}
              loadingLabel={t("privacy.exportRunning")}
              successLabel={t("privacy.exportDone")}
              errorLabel={t("common.retry")}
              onPress={() => {
                setExportedAt(Date.now());
                exportMutation.mutate();
              }}
            />
          </View>
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <View style={styles.dataRow}>
            <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600", flex: 1 }}>{t("privacy.historyTitle")}</Text>
            <Button
              label={historyOpen ? t("privacy.historyHide") : t("privacy.historyShow")}
              onPress={() => setHistoryOpen((v) => !v)}
              variant="secondary"
              compact
            />
          </View>
          {historyOpen && (
            <View style={styles.historyList}>
              {(consentsQuery.data ?? []).map((consent) => (
                <View key={consent.consentType} style={styles.historyRow}>
                  <Ionicons
                    name={consent.granted ? "checkmark-circle" : "close-circle"}
                    size={16}
                    color={consent.granted ? "#23845b" : tokens.textTertiary}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: tokens.textPrimary, fontSize: 13 }}>
                      {t(
                        CONSENT_TYPES.find((c) => c.type === consent.consentType)?.labelKey ??
                          HISTORY_ONLY_CONSENT_LABELS[consent.consentType] ??
                          consent.consentType,
                      )}
                    </Text>
                    <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                      {consent.granted && consent.grantedAt
                        ? `${t("privacy.historyGranted")} ${formatDate(consent.grantedAt)}`
                        : !consent.granted && consent.revokedAt
                          ? `${t("privacy.historyRevoked")} ${formatDate(consent.revokedAt)}`
                          : t("privacy.historyNeverSet")}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </FadeSlideIn>

      <FadeSlideIn index={5}>
        {!confirmingDelete ? (
          <Button
            label={t("profile.deleteAccount")}
            onPress={() => setConfirmingDelete(true)}
            variant="destructive"
            style={styles.deleteButton}
          />
        ) : (
          <View style={[styles.card, styles.dangerCard, { backgroundColor: tokens.surface, borderColor: tokens.error }]}>
            <View style={styles.confirmColumn}>
              <Text style={{ color: tokens.textPrimary }}>{t(socialLogin ? "profile.deleteAccountConfirmTitleSocial" : "profile.deleteAccountConfirmTitle")}</Text>
              <TextInput
                style={[styles.input, { borderColor: tokens.separator, color: tokens.textPrimary }]}
                placeholder={t(socialLogin ? "profile.deleteAccountSocialPlaceholder" : "profile.deleteAccountPasswordPlaceholder")}
                placeholderTextColor={tokens.textTertiary}
                secureTextEntry={!socialLogin}
                autoCapitalize={socialLogin ? "characters" : "none"}
                value={password}
                onChangeText={setPassword}
              />
              <View style={styles.confirmActions}>
                <Button
                  label={t("profile.deleteAccountCancel")}
                  onPress={() => {
                    setConfirmingDelete(false);
                    setPassword("");
                  }}
                  variant="secondary"
                  style={styles.confirmButton}
                />
                <Button
                  label={t("profile.deleteAccountConfirm")}
                  onPress={() => deleteAccountMutation.mutate()}
                  variant="destructive"
                  disabled={password.trim().length === 0 || deleteAccountMutation.isPending}
                  style={styles.confirmButton}
                />
              </View>
            </View>
          </View>
        )}
      </FadeSlideIn>

      <SuccessOverlay visible={showSuccess} onDone={() => setShowSuccess(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  introTitle: { fontSize: 24, fontWeight: "700", marginBottom: spacing.xs },
  introDescription: { fontSize: 13, lineHeight: 18 },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING, gap: spacing.sm },
  divider: { height: 1, marginVertical: spacing.xs },
  consentRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  consentGroup: { marginBottom: spacing.md },
  groupLabel: { fontSize: 13, fontWeight: "500", marginBottom: spacing.xs, marginLeft: spacing.xs },
  consentTextColumn: { flex: 1, gap: PROFILE_LABEL_GAP },
  subscriptionPlanRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  planBadge: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: 999 },
  planBadgeText: { fontSize: 12, fontWeight: "700" },
  benefitRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs },
  dataRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  exportButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  historyList: { gap: spacing.sm, marginTop: spacing.xs },
  historyRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  deleteButton: {},
  dangerCard: { borderWidth: 1 },
  confirmColumn: { gap: spacing.sm },
  input: { borderWidth: 1, borderRadius: 8, padding: spacing.md, fontSize: 15 },
  confirmActions: { flexDirection: "row", gap: spacing.sm },
  confirmButton: { flex: 1 },
});
