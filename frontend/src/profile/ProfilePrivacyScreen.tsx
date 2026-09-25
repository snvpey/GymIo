import React, { useState } from "react";
import { Alert, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/Button";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { useAuthStore } from "@/auth/useAuthStore";
import { privacyService } from "@/services/privacyService";
import { ApiError } from "@/services/apiClient";
import { ProfileSubScreenHeader } from "./ProfileSubScreenHeader";
import { PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW, profileScreenBackground } from "./profileDesign";

// Health data & personalization match the Figma "Confidentialité" frame's two consent toggles;
// analytics/marketing are kept too since they're real, already-working consent types the Figma
// frame simply doesn't happen to show.
const CONSENT_TYPES = [
  { type: "HEALTH_DATA", labelKey: "privacy.consentTypeHealthData", descriptionKey: "privacy.consentTypeHealthDataDescription" },
  { type: "PERSONALIZATION", labelKey: "privacy.consentTypePersonalization", descriptionKey: "privacy.consentTypePersonalizationDescription" },
  { type: "ANALYTICS", labelKey: "privacy.consentTypeAnalytics", descriptionKey: "privacy.consentTypeAnalyticsDescription" },
  { type: "MARKETING", labelKey: "privacy.consentTypeMarketing", descriptionKey: "privacy.consentTypeMarketingDescription" },
];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/** Follows the "Confidentialité" frame of the Figma profile mockup - intro block, a "CONSENTEMENTS"
 * card with real toggle rows (2 new consent types added to match the mockup, existing ones kept),
 * and a "GESTION DES DONNÉES" card. The Figma's export row says "ZIP · sous 48h" and its delete
 * row says data is kept 30 days - the real export is an immediate JSON share and the real delete
 * is immediate and permanent, so the copy here says that instead of matching the mockup's wording.
 * The consent-history row is a real inline reveal of each consent's granted/revoked timestamps
 * rather than a fabricated navigation destination. */
export function ProfilePrivacyScreen() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const queryClient = useQueryClient();
  const logout = useAuthStore((state) => state.logout);
  const [showSuccess, setShowSuccess] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [password, setPassword] = useState("");

  const consentsQuery = useQuery({ queryKey: ["privacy-consents"], queryFn: privacyService.getConsents });

  const updateConsentMutation = useMutation({
    mutationFn: ({ type, granted }: { type: string; granted: boolean }) => privacyService.updateConsent(type, granted),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["privacy-consents"] });
      setShowSuccess(true);
    },
  });

  const exportMutation = useMutation({
    mutationFn: privacyService.exportData,
    onSuccess: (data) => {
      Share.share({ message: JSON.stringify(data, null, 2) });
    },
    onError: () => {
      Alert.alert(t("privacy.exportError"));
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => privacyService.deleteAccount(password),
    onSuccess: () => logout(),
    onError: (error: unknown) => {
      const message =
        error instanceof ApiError && error.problem.status === 401
          ? t("profile.deleteAccountErrorInvalidPassword")
          : t("profile.deleteAccountErrorGeneric");
      Alert.alert(message);
    },
  });

  if (consentsQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }

  const grantedByType = new Map(consentsQuery.data?.map((consent) => [consent.consentType, consent.granted]));
  const background = profileScreenBackground(mode, tokens.groupedBackground);

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ProfileSubScreenHeader title={t("profile.menuPrivacy")} />
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
        <FadeSlideIn index={0}>
          <Text style={[styles.introTitle, { color: tokens.textPrimary }]}>{t("privacy.introTitle")}</Text>
          <Text style={[styles.introDescription, { color: tokens.textSecondary }]}>{t("privacy.introDescription")}</Text>
        </FadeSlideIn>

        <FadeSlideIn index={1}>
          <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("privacy.consentsTitle")}</Text>
          <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
            {CONSENT_TYPES.map((consent, index) => (
              <View key={consent.type}>
                {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
                <View style={styles.consentRow}>
                  <View style={styles.consentTextColumn}>
                    <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t(consent.labelKey)}</Text>
                    <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t(consent.descriptionKey)}</Text>
                  </View>
                  <Switch
                    value={grantedByType.get(consent.type) ?? false}
                    onValueChange={(granted) => updateConsentMutation.mutate({ type: consent.type, granted })}
                    trackColor={{ true: tokens.accent }}
                  />
                </View>
              </View>
            ))}
          </View>
        </FadeSlideIn>

        <FadeSlideIn index={2}>
          <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("privacy.dataManagementTitle")}</Text>
          <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
            <View style={styles.dataRow}>
              <View style={styles.consentTextColumn}>
                <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t("privacy.exportTitle")}</Text>
                <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("privacy.exportDescription")}</Text>
              </View>
              <Button
                label={t("privacy.exportAction")}
                onPress={() => exportMutation.mutate()}
                variant="secondary"
                disabled={exportMutation.isPending}
                style={styles.inlineButton}
              />
            </View>
            <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
            <View style={styles.dataRow}>
              <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600", flex: 1 }}>{t("privacy.historyTitle")}</Text>
              <Button
                label={historyOpen ? t("privacy.historyHide") : t("privacy.historyShow")}
                onPress={() => setHistoryOpen((v) => !v)}
                variant="plain"
                style={styles.inlineButton}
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
                        {t(CONSENT_TYPES.find((c) => c.type === consent.consentType)?.labelKey ?? consent.consentType)}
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

        <FadeSlideIn index={3}>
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
                <Text style={{ color: tokens.textPrimary }}>{t("profile.deleteAccountConfirmTitle")}</Text>
                <TextInput
                  style={[styles.input, { borderColor: tokens.separator, color: tokens.textPrimary }]}
                  placeholder={t("profile.deleteAccountPasswordPlaceholder")}
                  placeholderTextColor={tokens.textTertiary}
                  secureTextEntry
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
      </ScrollView>

      <SuccessOverlay visible={showSuccess} onDone={() => setShowSuccess(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  introTitle: { fontSize: 24, fontWeight: "700", marginBottom: 4 },
  introDescription: { fontSize: 13, lineHeight: 18 },
  sectionLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, marginBottom: spacing.sm, textTransform: "uppercase" },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: spacing.md, gap: spacing.sm },
  divider: { height: 1, marginVertical: spacing.xs },
  consentRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  consentTextColumn: { flex: 1, gap: 2 },
  dataRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  inlineButton: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  historyList: { gap: spacing.sm, marginTop: spacing.xs },
  historyRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  deleteButton: {},
  dangerCard: { borderWidth: 1 },
  confirmColumn: { gap: spacing.sm },
  input: { borderWidth: 1, borderRadius: 8, padding: spacing.md, fontSize: 15 },
  confirmActions: { flexDirection: "row", gap: spacing.sm },
  confirmButton: { flex: 1 },
});
