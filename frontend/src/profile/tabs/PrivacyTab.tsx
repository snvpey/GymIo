import React, { useRef, useState } from "react";
import { Pressable, Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/Button";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { StatusButton, useProcessStatus } from "@/components/motion/StatusButton";
import { DetailRow, DetailText, OriginFrame, SharedLayoutModal, measureOrigin } from "@/components/motion/SharedLayoutModal";
import { useAuthStore } from "@/auth/useAuthStore";
import { BODY_DATA_CONSENT, privacyService } from "@/services/privacyService";
import { ApiError } from "@/services/apiClient";
import { UserProfile, userService } from "@/services/userService";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW } from "../profileDesign";
import { PhysicalConstraintsCard } from "./PhysicalConstraintsCard";

// BODY_DATA (KAN-106) is enforced server side: body measurement writes are refused without it.
const CONSENT_TYPES = [
  { type: BODY_DATA_CONSENT, labelKey: "privacy.consentTypeBodyData", descriptionKey: "privacy.consentTypeBodyDataDescription" },
  { type: "HEALTH_DATA", labelKey: "privacy.consentTypeHealthData", descriptionKey: "privacy.consentTypeHealthDataDescription" },
  { type: "PERSONALIZATION", labelKey: "privacy.consentTypePersonalization", descriptionKey: "privacy.consentTypePersonalizationDescription" },
  { type: "ANALYTICS", labelKey: "privacy.consentTypeAnalytics", descriptionKey: "privacy.consentTypeAnalyticsDescription" },
  { type: "MARKETING", labelKey: "privacy.consentTypeMarketing", descriptionKey: "privacy.consentTypeMarketingDescription" },
];
type ConsentType = (typeof CONSENT_TYPES)[number];

// GYM-128: grouped by purpose (what the data is for), no global "accept all".
const CONSENT_GROUPS: { titleKey: string; types: string[] }[] = [
  { titleKey: "privacy.groupHealth", types: [BODY_DATA_CONSENT, "HEALTH_DATA"] },
  // No AI in GymIo: the former AI_TRAINING consent was removed (backend 040-remove-ai-training-dataset).
  { titleKey: "privacy.groupPersonalization", types: ["PERSONALIZATION"] },
  { titleKey: "privacy.groupImprovement", types: ["ANALYTICS", "MARKETING"] },
];

// PHYSICAL_CONSTRAINTS (KAN-76) is managed by PhysicalConstraintsCard. Listed for the history only.
const HISTORY_ONLY_CONSENT_LABELS: Record<string, string> = {
  PHYSICAL_CONSTRAINTS: "privacy.consentTypePhysicalConstraints",
};

// No payment backend on this branch: the "Formule" shows the truthful free tier, no fake plan.
const FREE_BENEFIT_KEYS = [
  "privacy.subscriptionBenefitTracking",
  "privacy.subscriptionBenefitStats",
  "privacy.subscriptionBenefitExport",
];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * "Confidentialité" tab of the Profile screen. GYM-151: one line per item at rest; every
 * explanation (what a consent is for, what the export contains, the free plan, the consent
 * history) opens in a card that grows out of the row (SharedLayoutModal). Turning a consent ON
 * always shows its explanation first, with an explicit "Activer": a consent is never given from a
 * switch alone. Turning it off stays one tap. Consent, export and deletion logic are unchanged.
 */
export function PrivacyTab({ profile: _profile }: { profile: UserProfile }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const logout = useAuthStore((state) => state.logout);
  // Google/Apple accounts have no password known to the user: they confirm with "SUPPRIMER".
  const socialLogin = useAuthStore((state) => state.user?.socialLogin ?? false);
  const [showSuccess, setShowSuccess] = useState(false);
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

  // Revoking BODY_DATA only blocks new entries: stored data stays unless the user erases it (KAN-106).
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
    onError: () => showAlert(t("privacy.exportError")),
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
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("privacy.consentsTitle")}</Text>
        {CONSENT_GROUPS.map((group) => (
          <View key={group.titleKey} style={styles.consentGroup}>
            <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{t(group.titleKey)}</Text>
            <View style={[styles.groupCard, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
              {group.types
                .map((type) => CONSENT_TYPES.find((c) => c.type === type)!)
                .map((consent, index) => (
                  <View key={consent.type}>
                    {index > 0 && <View style={[styles.rowDivider, { backgroundColor: tokens.separator }]} />}
                    <ConsentRow
                      consent={consent}
                      granted={grantedByType.get(consent.type) ?? false}
                      saving={updateConsentMutation.isPending && updateConsentMutation.variables?.type === consent.type}
                      onChange={(granted) => updateConsentMutation.mutate({ type: consent.type, granted })}
                    />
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
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("privacy.dataManagementTitle")}</Text>
        <View style={[styles.groupCard, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
          <DetailRow icon="ribbon-outline" label={t("privacy.subscriptionTitle")} value={t("privacy.subscriptionCurrentPlanName")}>
            <DetailText>{t("privacy.subscriptionCurrentPlanDescription")}</DetailText>
            <View style={{ gap: spacing.xs }}>
              {FREE_BENEFIT_KEYS.map((key) => (
                <View key={key} style={styles.benefitRow}>
                  <Ionicons name="checkmark-circle" size={16} color="#23845b" />
                  <Text style={{ color: tokens.textPrimary, fontSize: 14, flex: 1 }}>{t(key)}</Text>
                </View>
              ))}
            </View>
            <DetailText muted>{t("privacy.subscriptionManageDescription")}</DetailText>
            <DetailText muted>{t("privacy.subscriptionHistoryEmpty")}</DetailText>
          </DetailRow>
          <View style={[styles.rowDivider, { backgroundColor: tokens.separator }]} />
          <DetailRow
            icon="download-outline"
            label={t("privacy.exportTitle")}
            trailing={
              <StatusButton
                variant="secondary"
                style={styles.rowTrailingButton}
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
            }>
            <DetailText>{t("privacy.exportDescription")}</DetailText>
          </DetailRow>
          <View style={[styles.rowDivider, { backgroundColor: tokens.separator }]} />
          <DetailRow icon="time-outline" label={t("privacy.historyTitle")}>
            {(consentsQuery.data ?? []).length === 0 && <DetailText muted>{t("privacy.consentsEmpty")}</DetailText>}
            {(consentsQuery.data ?? []).map((consent) => (
              <View key={consent.consentType} style={styles.historyRow}>
                <Ionicons
                  name={consent.granted ? "checkmark-circle" : "close-circle"}
                  size={16}
                  color={consent.granted ? "#23845b" : tokens.textTertiary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: tokens.textPrimary, fontSize: 14 }}>
                    {t(
                      CONSENT_TYPES.find((c) => c.type === consent.consentType)?.labelKey ??
                        HISTORY_ONLY_CONSENT_LABELS[consent.consentType] ??
                        consent.consentType,
                    )}
                  </Text>
                  <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
                    {consent.granted && consent.grantedAt
                      ? `${t("privacy.historyGranted")} ${formatDate(consent.grantedAt)}`
                      : !consent.granted && consent.revokedAt
                        ? `${t("privacy.historyRevoked")} ${formatDate(consent.revokedAt)}`
                        : t("privacy.historyNeverSet")}
                  </Text>
                </View>
              </View>
            ))}
          </DetailRow>
        </View>
      </FadeSlideIn>

      <FadeSlideIn index={4}>
        {!confirmingDelete ? (
          <Button label={t("profile.deleteAccount")} onPress={() => setConfirmingDelete(true)} variant="destructive" />
        ) : (
          <View style={[styles.card, styles.dangerCard, { backgroundColor: tokens.surface, borderColor: tokens.error }]}>
            <View style={styles.confirmColumn}>
              <Text style={{ color: tokens.textPrimary }}>
                {t(socialLogin ? "profile.deleteAccountConfirmTitleSocial" : "profile.deleteAccountConfirmTitle")}
              </Text>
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

/**
 * One consent: its name, its state in words and a switch. Tapping the row explains it; switching
 * it on opens the same card with "Activer", so the user reads what they agree to before agreeing.
 */
function ConsentRow({
  consent,
  granted,
  saving,
  onChange,
}: {
  consent: ConsentType;
  granted: boolean;
  saving: boolean;
  onChange: (granted: boolean) => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  const [origin, setOrigin] = useState<OriginFrame | null>(null);
  const [open, setOpen] = useState(false);
  const label = t(consent.labelKey);
  const stateLabel = saving ? t("common.saving") : granted ? t("privacy.consentOn") : t("privacy.consentOff");

  const openCard = async () => {
    setOrigin(await measureOrigin(rowRef));
    setOpen(true);
  };

  return (
    <>
      <View ref={rowRef} collapsable={false}>
        <Pressable
          onPress={openCard}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${stateLabel}`}
          accessibilityHint={t("common.openDetail")}
          style={({ pressed }) => [styles.consentRow, pressed && { backgroundColor: tokens.surfaceSecondary }]}>
          <Text style={[styles.consentLabel, { color: tokens.textPrimary }]} numberOfLines={2}>
            {label}
          </Text>
          <Text style={[styles.consentState, { color: tokens.textSecondary }]} accessibilityLiveRegion="polite">
            {stateLabel}
          </Text>
          <Switch
            value={granted}
            onValueChange={(value) => (value ? openCard() : onChange(false))}
            trackColor={{ false: tokens.surfaceSecondary, true: tokens.accent }}
            thumbColor={granted ? tokens.onAccent : tokens.surface}
            accessibilityLabel={label}
          />
        </Pressable>
      </View>
      <SharedLayoutModal
        visible={open}
        origin={origin}
        onClose={() => setOpen(false)}
        title={label}
        footer={
          <Button
            label={granted ? t("privacy.consentTurnOff") : t("privacy.consentTurnOn")}
            variant={granted ? "secondary" : "primary"}
            onPress={() => {
              onChange(!granted);
              setOpen(false);
            }}
          />
        }>
        <DetailText>{t(consent.descriptionKey)}</DetailText>
        <DetailText muted>{t("privacy.consentRevocableAnytime")}</DetailText>
      </SharedLayoutModal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  introTitle: { fontSize: 24, fontWeight: "700" },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING, gap: spacing.sm },
  groupCard: { borderRadius: PROFILE_CARD_RADIUS, overflow: "hidden" },
  rowDivider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.md },
  consentGroup: { marginBottom: spacing.md },
  groupLabel: { fontSize: 13, fontWeight: "500", marginBottom: spacing.xs, marginLeft: spacing.xs },
  consentRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 56, paddingHorizontal: spacing.md },
  consentLabel: { flex: 1, fontSize: 15, fontWeight: "600" },
  consentState: { fontSize: 12, fontWeight: "500" },
  // StatusButton defaults to alignSelf "flex-start", which pinned it to the top of the row:
  // centre it so it sits on the same line as the row label.
  rowTrailingButton: { alignSelf: "center" },
  benefitRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  historyRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dangerCard: { borderWidth: 1 },
  confirmColumn: { gap: spacing.sm },
  input: { borderWidth: 1, borderRadius: 8, padding: spacing.md, fontSize: 15 },
  confirmActions: { flexDirection: "row", gap: spacing.sm },
  confirmButton: { flex: 1 },
});
