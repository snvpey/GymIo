import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { radius, spacing } from "@/theme/tokens";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { SettingsLink } from "@/components/SettingsLink";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { userService } from "@/services/userService";
import { BODY_DATA_CONSENT, BODY_DATA_CONSENT_REQUIRED_ERROR, privacyService } from "@/services/privacyService";
import { ApiError } from "@/services/apiClient";
import {
  getLatestBodyMassKg,
  getLatestStepCount,
  isHealthKitPlatform,
  requestHealthKitAuthorization,
} from "@/services/healthKitService";
import { AttractButton } from "@/components/motion/AttractButton";
import { StatusButton, useProcessStatus } from "@/components/motion/StatusButton";
import { DetailRow, DetailText } from "@/components/motion/SharedLayoutModal";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW } from "./profileDesign";
import i18n from "@/i18n";
import { formatDecimal } from "@/utils/format";
import { APPLE_HEALTH_PINK } from "@/theme/fixedColors";

/**
 * Entry point for the previously-inert "Lier Apple Santé" stat tile on ProfileHomeScreen.
 *
 * Apple Health/HealthKit is iOS-only and needs a native module Expo Go can't load (see
 * healthKitService.ts and ARCHITECTURE.md - this whole app now needs a dev-client build, not
 * Expo Go, to actually exercise this screen on a device). On Android this screen only explains
 * that, rather than faking a connected state.
 *
 * HealthKit never tells a reading app whether read access was granted or denied - only that the
 * permission request was shown - so this screen is upfront about that instead of pretending a
 * "connected" checkmark means data will actually show up.
 *
 * Reuses the existing generic consent mechanism (Profil > Confidentialité already has a
 * "HEALTH_DATA" consent type with French copy about Apple Santé - see privacyService.ts) rather
 * than inventing a second, HealthKit-specific consent flag: authorizing here also records that
 * consent, and revoking it from the Confidentialité screen is still the one place to withdraw it.
 */
export function HealthSettings() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();

  const [authRequested, setAuthRequested] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [importSubmittedAt, setImportSubmittedAt] = useState(0);

  const stepsQuery = useQuery({
    queryKey: ["healthkit", "steps"],
    queryFn: getLatestStepCount,
    enabled: isHealthKitPlatform && authRequested,
  });
  const weightQuery = useQuery({
    queryKey: ["healthkit", "weight"],
    queryFn: getLatestBodyMassKg,
    enabled: isHealthKitPlatform && authRequested,
  });

  const authorizeMutation = useMutation({
    mutationFn: async () => {
      await requestHealthKitAuthorization();
      // Best-effort - a failure here shouldn't block the HealthKit flow itself.
      await privacyService.updateConsent("HEALTH_DATA", true).catch(() => undefined);
    },
    onSuccess: () => {
      setAuthRequested(true);
      queryClient.invalidateQueries({ queryKey: ["healthkit"] });
    },
  });

  // Weight is a body measurement: the backend refuses it without the BODY_DATA consent (KAN-106).
  // Importing from Apple Santé is not an implicit consent, so the same explicit card as in
  // MeasurementsTab is shown when the backend answers with the consent-required error code.
  const [bodyDataPromptVisible, setBodyDataPromptVisible] = useState(false);
  const [pendingWeight, setPendingWeight] = useState<{ weightKg: number; measuredAt?: string | null } | null>(null);

  const importWeightMutation = useMutation({
    mutationFn: (input: { weightKg: number; measuredAt?: string | null }) => userService.recordBodyMeasurement(input),
    onSuccess: () => {
      setBodyDataPromptVisible(false);
      setPendingWeight(null);
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["profile", "bodyMeasurementHistory"] });
      setShowSuccess(true);
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.problem.errorCode === BODY_DATA_CONSENT_REQUIRED_ERROR) {
        setPendingWeight(input);
        setBodyDataPromptVisible(true);
      }
    },
  });

  const grantBodyDataMutation = useMutation({
    mutationFn: () => privacyService.updateConsent(BODY_DATA_CONSENT, true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["privacy-consents"] });
      if (pendingWeight) {
        importWeightMutation.mutate(pendingWeight);
      }
    },
  });

  const importStatus = useProcessStatus({ ...importWeightMutation, submittedAt: importSubmittedAt });

  if (!isHealthKitPlatform) {
    return <EmptyState icon="logo-apple" message={t("health.unsupportedDescription")} />;
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
        <FadeSlideIn index={0}>
          <View style={[styles.summaryCard, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
            <View style={styles.summaryIconRow}>
              <Ionicons name="logo-apple" size={20} color={tokens.textPrimary} />
              <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>{t("health.title")}</Text>
            </View>
            <Text style={[styles.summaryIntro, { color: tokens.textSecondary }]}>{t("health.introShort")}</Text>
            {/* Particles drawn into the button while pressed / while the permission sheet is up. */}
            <AttractButton
              label={authRequested ? t("health.reconnectAction") : t("health.connectAction")}
              onPress={() => authorizeMutation.mutate()}
              loading={authorizeMutation.isPending}
              particleColor={APPLE_HEALTH_PINK}
              background={tokens.accent}
              foreground={tokens.onAccent}
            />
          </View>
        </FadeSlideIn>

        {authRequested && (
          <FadeSlideIn index={1}>
            <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("health.dataTitle")}</Text>
            <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
              <View style={styles.dataRow}>
                <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("health.stepsLabel")}</Text>
                <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "700" }}>
                  {stepsQuery.data ? stepsQuery.data.steps : t("health.noData")}
                </Text>
              </View>
              <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
              <View style={styles.dataRow}>
                <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("health.weightLabel")}</Text>
                <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "700" }}>
                  {weightQuery.data ? `${formatDecimal(weightQuery.data.weightKg)} ${i18n.t("units.kg")}` : t("health.noData")}
                </Text>
              </View>
              {weightQuery.data && (
                <StatusButton
                  fullWidth
                  style={styles.importButton}
                  status={bodyDataPromptVisible ? "idle" : importStatus}
                  icon="download-outline"
                  label={t("health.importWeightAction")}
                  loadingLabel={t("health.importing")}
                  successLabel={t("health.imported")}
                  errorLabel={t("common.retry")}
                  onPress={() => {
                    setImportSubmittedAt(Date.now());
                    importWeightMutation.mutate({ weightKg: weightQuery.data!.weightKg, measuredAt: weightQuery.data!.measuredAt });
                  }}
                />
              )}
              {bodyDataPromptVisible && (
                <View testID="health-body-data-consent-prompt" style={styles.consentBox}>
                  <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "700" }}>{t("privacy.bodyDataConsentTitle")}</Text>
                  <Text style={{ color: tokens.textSecondary, fontSize: 13, lineHeight: 18 }}>
                    {t("privacy.bodyDataConsentExplanation")}
                  </Text>
                  <Text style={{ color: tokens.textSecondary, fontSize: 12, lineHeight: 17 }}>
                    {t("privacy.bodyDataConsentRevocable")}
                  </Text>
                  <View style={styles.consentActions}>
                    <Button
                      label={t("privacy.bodyDataConsentRefuse")}
                      variant="secondary"
                      onPress={() => {
                        setBodyDataPromptVisible(false);
                        setPendingWeight(null);
                      }}
                    />
                    <Button
                      label={t("privacy.bodyDataConsentAccept")}
                      onPress={() => grantBodyDataMutation.mutate()}
                      disabled={grantBodyDataMutation.isPending}
                    />
                  </View>
                  {grantBodyDataMutation.isError && (
                    <Text style={{ color: tokens.error, fontSize: 12 }}>{t("privacy.bodyDataConsentError")}</Text>
                  )}
                </View>
              )}
              {importWeightMutation.isError && !bodyDataPromptVisible && (
                <Text style={{ color: tokens.error, fontSize: 12, marginTop: spacing.sm }}>{t("health.importError")}</Text>
              )}
            </View>
          </FadeSlideIn>
        )}

        {/* GYM-151: the long explanations open from one row instead of sitting under the card. */}
        <FadeSlideIn index={2}>
          <View style={[styles.infoCard, { backgroundColor: tokens.surface }]}>
            <DetailRow icon="information-circle-outline" label={t("health.howItWorks")}>
              <DetailText>{t("health.intro")}</DetailText>
              <DetailText muted>{t("health.privacyNote")}</DetailText>
              <SettingsLink />
            </DetailRow>
          </View>
        </FadeSlideIn>
      </ScrollView>

      <SuccessOverlay visible={showSuccess} onDone={() => setShowSuccess(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  summaryCard: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  summaryIconRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  summaryTitle: { fontSize: 15, fontWeight: "700" },
  summaryIntro: { fontSize: 13, lineHeight: 18 },
  connectButton: { marginTop: spacing.sm },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING },
  dataRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: spacing.xs },
  divider: { height: 1, marginVertical: spacing.xs },
  importButton: { marginTop: spacing.md },
  infoCard: { borderRadius: PROFILE_CARD_RADIUS, overflow: "hidden" },
  consentBox: { marginTop: spacing.md, gap: spacing.sm },
  consentActions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
});
