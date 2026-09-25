import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { WheelPicker } from "@/components/WheelPicker";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { BodyMeasurement, Sex, userService } from "@/services/userService";
import { ProfileSubScreenHeader } from "./ProfileSubScreenHeader";
import { PROFILE_ACCENT, PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW, PROFILE_SUMMARY_CARD_BG, profileScreenBackground } from "./profileDesign";

// Indicative population averages, not a medical claim — used only as a starting wheel position
// when the user has never recorded a measurement (Besoin.txt: no medical diagnostic implied).
const AVERAGE_BY_SEX: Record<Sex, { weight: number; height: number }> = {
  MALE: { weight: 80, height: 175 },
  FEMALE: { weight: 65, height: 162 },
};
const NEUTRAL_AVERAGE = { weight: 72, height: 168 };

function defaultMeasurementsFor(sex: Sex | null): { weight: number; height: number } {
  return sex ? AVERAGE_BY_SEX[sex] : NEUTRAL_AVERAGE;
}

function formatDelta(current: number | null, previous: number | null, unit: string): string | null {
  if (current == null || previous == null) return null;
  const delta = current - previous;
  if (Math.abs(delta) < 0.05) return null;
  const sign = delta > 0 ? "+" : "−";
  return `${sign}${Math.abs(delta).toFixed(1)} ${unit}`;
}

/** Follows the "Mensurations" frame of the Figma profile mockup - a dark "latest reading" summary
 * card, a weight-progression bar chart built from real history (no fixed-width chart library in
 * the project, so this is a handful of Views sized proportionally), then the existing
 * wheel-picker add-measurement flow, now tucked behind the header's "Ajouter" link. */
export function ProfileMeasurementsScreen() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const queryClient = useQueryClient();

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const historyQuery = useQuery({
    queryKey: ["profile", "bodyMeasurementHistory"],
    queryFn: userService.getBodyMeasurementHistory,
  });

  const [weightKg, setWeightKg] = useState<number | null>(null);
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const recordMutation = useMutation({
    mutationFn: (input: { weightKg: number; heightCm: number }) => userService.recordBodyMeasurement(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["profile", "bodyMeasurementHistory"] });
      setShowSuccess(true);
      setShowAddForm(false);
    },
  });

  // Backend returns newest-first; chart wants oldest-first (left to right), last 12 entries.
  const chronological = useMemo(() => {
    const content = historyQuery.data?.content ?? [];
    return [...content].reverse().slice(-12);
  }, [historyQuery.data]);

  const weightSeries = chronological.filter((m) => m.weightKg != null).map((m) => m.weightKg as number);
  const weightMin = weightSeries.length > 0 ? Math.min(...weightSeries) : 0;
  const weightMax = weightSeries.length > 0 ? Math.max(...weightSeries) : 0;
  const weightRange = Math.max(weightMax - weightMin, 0.1);
  const weightChangePercent =
    weightSeries.length >= 2 ? ((weightSeries[weightSeries.length - 1] - weightSeries[0]) / weightSeries[0]) * 100 : null;

  const latest: BodyMeasurement | null = historyQuery.data?.content[0] ?? null;
  const previous: BodyMeasurement | null = historyQuery.data?.content[1] ?? null;

  if (profileQuery.isLoading || historyQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }
  if (profileQuery.isError || !profileQuery.data) {
    return <EmptyState icon="alert-circle-outline" message={t("common.error")} />;
  }

  const profile = profileQuery.data;
  const defaults = defaultMeasurementsFor(profile.sex);
  const defaultWeightKg = profile.latestWeightKg ?? defaults.weight;
  const defaultHeightCm = profile.latestHeightCm ?? defaults.height;
  const background = profileScreenBackground(mode, tokens.groupedBackground);

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ProfileSubScreenHeader
        title={t("profile.menuMeasurements")}
        rightLabel={t("profile.measurementsAddAction")}
        onRightPress={() => setShowAddForm(true)}
        rightDisabled={showAddForm}
      />
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
        <FadeSlideIn index={0}>
          {latest ? (
            <View style={[styles.summaryCard, { backgroundColor: PROFILE_SUMMARY_CARD_BG }]}>
              <Text style={styles.summaryDate}>
                {new Date(latest.measuredAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })},{" "}
                {new Date(latest.measuredAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
              </Text>
              <View style={styles.summaryRow}>
                <View style={styles.summaryStat}>
                  <Text style={styles.summaryStatLabel}>{t("profile.measurementsSummaryWeight")}</Text>
                  <Text style={styles.summaryStatValue}>{latest.weightKg != null ? `${latest.weightKg} kg` : "—"}</Text>
                  {formatDelta(latest.weightKg, previous?.weightKg ?? null, "kg") && (
                    <Text style={styles.summaryStatDelta}>{formatDelta(latest.weightKg, previous?.weightKg ?? null, "kg")}</Text>
                  )}
                </View>
                <View style={styles.summaryStat}>
                  <Text style={styles.summaryStatLabel}>{t("profile.measurementsSummaryHeight")}</Text>
                  <Text style={styles.summaryStatValue}>{latest.heightCm != null ? `${latest.heightCm} cm` : "—"}</Text>
                </View>
                {latest.waistCircumferenceCm != null && (
                  <View style={styles.summaryStat}>
                    <Text style={styles.summaryStatLabel}>{t("profile.recordMeasurement")}</Text>
                    <Text style={styles.summaryStatValue}>{latest.waistCircumferenceCm} cm</Text>
                    {formatDelta(latest.waistCircumferenceCm, previous?.waistCircumferenceCm ?? null, "cm") && (
                      <Text style={styles.summaryStatDelta}>
                        {formatDelta(latest.waistCircumferenceCm, previous?.waistCircumferenceCm ?? null, "cm")}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            </View>
          ) : (
            <Text style={{ color: tokens.textSecondary }}>{t("profile.measurementsSummaryEmpty")}</Text>
          )}
        </FadeSlideIn>

        {weightSeries.length >= 2 && (
          <FadeSlideIn index={1}>
            <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.measurementsProgressTitle")}</Text>
            <View style={[styles.chartCard, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
              <View style={styles.chartLegendRow}>
                <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "600" }}>
                  {t("profile.measurementsChartCaption", { count: chronological.length })}
                </Text>
                {weightChangePercent != null && (
                  <Text style={{ color: weightChangePercent <= 0 ? "#23845b" : tokens.error, fontSize: 13 }}>
                    {weightChangePercent > 0 ? "+" : ""}
                    {weightChangePercent.toFixed(1)} %
                  </Text>
                )}
              </View>
              <View style={styles.barsRow}>
                {chronological.map((m, index) => {
                  const value = m.weightKg;
                  const heightRatio = value != null ? 0.25 + (0.75 * (value - weightMin)) / weightRange : 0.05;
                  const isLast = index === chronological.length - 1;
                  return (
                    <View
                      key={m.id}
                      style={[
                        styles.bar,
                        { height: Math.max(8, heightRatio * 72), backgroundColor: isLast ? PROFILE_ACCENT : tokens.surfaceSecondary },
                      ]}
                    />
                  );
                })}
              </View>
            </View>
          </FadeSlideIn>
        )}

        <FadeSlideIn index={2}>
          {!showAddForm ? (
            <Button label={t("profile.recordMeasurement")} onPress={() => setShowAddForm(true)} style={styles.addButton} />
          ) : (
            <View>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.recordMeasurement")}</Text>
              <View style={styles.wheelRow}>
                <View style={styles.wheelColumn}>
                  <Text style={[styles.wheelLabel, { color: tokens.textSecondary }]}>{t("profile.weightKg")}</Text>
                  <WheelPicker value={weightKg ?? defaultWeightKg} onChange={setWeightKg} min={30} max={200} step={0.5} unit="kg" />
                </View>
                <View style={styles.wheelColumn}>
                  <Text style={[styles.wheelLabel, { color: tokens.textSecondary }]}>{t("profile.heightCm")}</Text>
                  <WheelPicker value={heightCm ?? defaultHeightCm} onChange={setHeightCm} min={100} max={220} step={1} unit="cm" />
                </View>
              </View>
              <Button
                label={t("profile.recordMeasurement")}
                onPress={() =>
                  recordMutation.mutate({ weightKg: weightKg ?? defaultWeightKg, heightCm: heightCm ?? defaultHeightCm })
                }
                disabled={recordMutation.isPending}
                style={styles.addButton}
              />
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
  summaryCard: { borderRadius: 22, padding: spacing.lg, gap: spacing.md },
  summaryDate: { color: "#b9b7b2", fontSize: 12 },
  summaryRow: { flexDirection: "row", justifyContent: "space-between" },
  summaryStat: { gap: 4 },
  summaryStatLabel: { color: "#b9b7b2", fontSize: 11 },
  summaryStatValue: { color: "#ffffff", fontSize: 18, fontWeight: "700" },
  summaryStatDelta: { color: "#79a9ff", fontSize: 11 },
  sectionLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, marginBottom: spacing.sm },
  chartCard: { borderRadius: PROFILE_CARD_RADIUS, padding: spacing.md, gap: spacing.sm },
  chartLegendRow: { flexDirection: "row", justifyContent: "space-between" },
  barsRow: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-end", height: 86 },
  bar: { flex: 1, borderRadius: 6, minWidth: 4 },
  addButton: {},
  wheelRow: { flexDirection: "row", gap: spacing.md },
  wheelColumn: { flex: 1 },
  wheelLabel: { fontSize: 12, textTransform: "uppercase", marginBottom: spacing.sm },
});
