import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { userService } from "@/services/userService";
import { privacyService } from "@/services/privacyService";
import {
  getLatestBodyMassKg,
  getLatestStepCount,
  isHealthKitPlatform,
  requestHealthKitAuthorization,
} from "@/services/healthKitService";
import { ProfileSubScreenHeader } from "./ProfileSubScreenHeader";
import { PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW, PROFILE_SUMMARY_CARD_BG, profileScreenBackground } from "./profileDesign";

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
export function ProfileHealthScreen() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const queryClient = useQueryClient();
  const background = profileScreenBackground(mode, tokens.groupedBackground);

  const [authRequested, setAuthRequested] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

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

  const importWeightMutation = useMutation({
    mutationFn: (input: { weightKg: number; measuredAt?: string | null }) => userService.recordBodyMeasurement(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["profile", "bodyMeasurementHistory"] });
      setShowSuccess(true);
    },
  });

  if (!isHealthKitPlatform) {
    return (
      <View style={{ flex: 1, backgroundColor: background }}>
        <ProfileSubScreenHeader title={t("health.title")} />
        <EmptyState icon="logo-apple" message={t("health.unsupportedDescription")} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ProfileSubScreenHeader title={t("health.title")} />
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
        <FadeSlideIn index={0}>
          <View style={[styles.summaryCard, { backgroundColor: PROFILE_SUMMARY_CARD_BG }]}>
            <View style={styles.summaryIconRow}>
              <Ionicons name="logo-apple" size={20} color="#ffffff" />
              <Text style={styles.summaryTitle}>{t("health.title")}</Text>
            </View>
            <Text style={styles.summaryIntro}>{t("health.intro")}</Text>
            <Button
              label={authRequested ? t("health.reconnectAction") : t("health.connectAction")}
              onPress={() => authorizeMutation.mutate()}
              variant="secondary"
              disabled={authorizeMutation.isPending}
              style={styles.connectButton}
            />
          </View>
        </FadeSlideIn>

        {authRequested && (
          <FadeSlideIn index={1}>
            <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("health.dataTitle")}</Text>
            <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
              <View style={styles.dataRow}>
                <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("health.stepsLabel")}</Text>
                <Text style={{ color: tokens.textPrimary, fontSize: 16, fontWeight: "700" }}>
                  {stepsQuery.data ? stepsQuery.data.steps : t("health.noData")}
                </Text>
              </View>
              <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
              <View style={styles.dataRow}>
                <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("health.weightLabel")}</Text>
                <Text style={{ color: tokens.textPrimary, fontSize: 16, fontWeight: "700" }}>
                  {weightQuery.data ? `${weightQuery.data.weightKg} kg` : t("health.noData")}
                </Text>
              </View>
              {weightQuery.data && (
                <Button
                  label={t("health.importWeightAction")}
                  onPress={() =>
                    importWeightMutation.mutate({ weightKg: weightQuery.data!.weightKg, measuredAt: weightQuery.data!.measuredAt })
                  }
                  disabled={importWeightMutation.isPending}
                  style={styles.importButton}
                />
              )}
              {importWeightMutation.isError && (
                <Text style={{ color: tokens.error, fontSize: 12, marginTop: spacing.sm }}>{t("health.importError")}</Text>
              )}
            </View>
          </FadeSlideIn>
        )}

        <FadeSlideIn index={2}>
          <Text style={[styles.privacyNote, { color: tokens.textTertiary }]}>{t("health.privacyNote")}</Text>
        </FadeSlideIn>
      </ScrollView>

      <SuccessOverlay visible={showSuccess} onDone={() => setShowSuccess(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  summaryCard: { borderRadius: 22, padding: spacing.lg, gap: spacing.sm },
  summaryIconRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  summaryTitle: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
  summaryIntro: { color: "#b9b7b2", fontSize: 13, lineHeight: 18 },
  connectButton: { marginTop: spacing.sm },
  sectionLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: spacing.md },
  dataRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: spacing.xs },
  divider: { height: 1, marginVertical: spacing.xs },
  importButton: { marginTop: spacing.md },
  privacyNote: { fontSize: 11, lineHeight: 16 },
});
