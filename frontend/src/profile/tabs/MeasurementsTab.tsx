import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/Button";
import { Ionicons } from "@expo/vector-icons";
import { WheelPicker } from "@/components/WheelPicker";
import { StatusButton, useProcessStatus } from "@/components/motion/StatusButton";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { BodyMeasurement, Sex, UserProfile, userService } from "@/services/userService";
import { BODY_DATA_CONSENT, BODY_DATA_CONSENT_REQUIRED_ERROR, privacyService } from "@/services/privacyService";
import { ApiError } from "@/services/apiClient";
import { showAlert } from "@/utils/alert";
import { formatDate, formatDecimal, formatTime } from "@/utils/format";
import {
  PROFILE_CARD_PADDING,
  PROFILE_CARD_RADIUS,
  PROFILE_LABEL_GAP,
  PROFILE_CARD_SHADOW,
} from "../profileDesign";
import i18n from "@/i18n";

// Fallback (GYM-154): "Je préfère ne pas préciser" and an unanswered question both start the
// wheels on the neutral average, between the two others.
const NEUTRAL_AVERAGE = { weight: 72, height: 168 };
const AVERAGE_BY_SEX: Record<Sex, { weight: number; height: number }> = {
  MALE: { weight: 80, height: 175 },
  FEMALE: { weight: 65, height: 162 },
  NOT_SPECIFIED: NEUTRAL_AVERAGE,
};

export function defaultMeasurementsFor(sex: Sex | null): { weight: number; height: number } {
  return sex ? AVERAGE_BY_SEX[sex] : NEUTRAL_AVERAGE;
}

function formatDelta(current: number | null, previous: number | null, unit: string): string | null {
  if (current == null || previous == null) return null;
  const delta = current - previous;
  if (Math.abs(delta) < 0.05) return null;
  const sign = delta > 0 ? "+" : "−";
  return `${sign}${formatDecimal(Math.abs(delta))} ${unit}`;
}

type SubTab = "mesures" | "progression" | "historique";

/**
 * "Mensurations" tab of the shared Profile hero+tabs screen. The updated Figma nests its own
 * 3-way Mesures/Progression/Historique switcher inside this tab - all three read the same
 * body-measurement history (there's no separate backend concept for each), just presented
 * differently: Mesures is the at-a-glance summary+chart+last 2 entries (what the old standalone
 * ProfileMeasurementsScreen showed), Progression is that same chart full-size, and Historique
 * lists every recorded entry instead of just the latest 2.
 */
export function MeasurementsTab({ profile }: { profile: UserProfile }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();

  const historyQuery = useQuery({
    queryKey: ["profile", "bodyMeasurementHistory"],
    queryFn: userService.getBodyMeasurementHistory,
  });

  const [subTab, setSubTab] = useState<SubTab>("mesures");
  const [weightKg, setWeightKg] = useState<number | null>(null);
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showConsentPrompt, setShowConsentPrompt] = useState(false);

  // Same query key as PrivacyTab, so granting here and toggling there stay in sync.
  const consentsQuery = useQuery({ queryKey: ["privacy-consents"], queryFn: privacyService.getConsents });
  const bodyDataGranted =
    consentsQuery.data?.some((consent) => consent.consentType === BODY_DATA_CONSENT && consent.granted) ?? false;

  const grantBodyDataMutation = useMutation({
    mutationFn: () => privacyService.updateConsent(BODY_DATA_CONSENT, true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["privacy-consents"] });
      setShowConsentPrompt(false);
      setShowAddForm(true);
    },
    onError: () => showAlert(t("privacy.bodyDataConsentError")),
  });

  const recordMutation = useMutation({
    mutationFn: (input: { weightKg: number; heightCm: number }) => userService.recordBodyMeasurement(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["profile", "bodyMeasurementHistory"] });
    },
    onError: (error: unknown) => {
      // Backend is the source of truth: if the consent was revoked elsewhere, ask again.
      if (error instanceof ApiError && error.problem.errorCode === BODY_DATA_CONSENT_REQUIRED_ERROR) {
        queryClient.invalidateQueries({ queryKey: ["privacy-consents"] });
        setShowAddForm(false);
        setShowConsentPrompt(true);
      } else {
        showAlert(t("profile.recordMeasurementError"));
      }
    },
  });

  // GYM-193: same save feedback as every other update (StatusButton); the form closes once
  // "Enregistré" has been seen.
  const [recordedAt, setRecordedAt] = useState(0);
  const recordStatus = useProcessStatus({ ...recordMutation, submittedAt: recordedAt });
  useEffect(() => {
    if (recordStatus !== "success") return undefined;
    const timer = setTimeout(() => setShowAddForm(false), 900);
    return () => clearTimeout(timer);
  }, [recordStatus]);

  const openAddForm = () => {
    if (bodyDataGranted) {
      setShowAddForm(true);
    } else {
      setShowConsentPrompt(true);
    }
  };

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

  if (historyQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }

  const defaults = defaultMeasurementsFor(profile.sex);
  const defaultWeightKg = profile.latestWeightKg ?? defaults.weight;
  const defaultHeightCm = profile.latestHeightCm ?? defaults.height;

  const chart = weightSeries.length >= 2 && (
    <View style={[styles.chartCard, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
      <View style={styles.chartLegendRow}>
        <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "600" }}>
          {t("profile.measurementsChartCaption", { count: chronological.length })}
        </Text>
        {weightChangePercent != null && (
          <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>
            {weightChangePercent > 0 ? "+" : ""}
            {formatDecimal(weightChangePercent)} %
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
              style={[styles.bar, { height: Math.max(8, heightRatio * 72), backgroundColor: isLast ? tokens.accent : tokens.surfaceSecondary }]}
            />
          );
        })}
      </View>
    </View>
  );

  // Short explanation + explicit choice before the first body measurement (KAN-106). Refusing just
  // closes the card: the rest of the app keeps working without body data.
  const consentPrompt = (
    <View testID="body-data-consent-prompt" style={[styles.consentCard, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
      <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "700" }}>{t("privacy.bodyDataConsentTitle")}</Text>
      <Text style={{ color: tokens.textSecondary, fontSize: 13, lineHeight: 18 }}>{t("privacy.bodyDataConsentExplanation")}</Text>
      <Text style={{ color: tokens.textSecondary, fontSize: 12, lineHeight: 17 }}>{t("privacy.bodyDataConsentRevocable")}</Text>
      <View style={styles.consentActions}>
        <Button
          label={t("privacy.bodyDataConsentRefuse")}
          onPress={() => setShowConsentPrompt(false)}
          variant="secondary"
          style={styles.consentButton}
        />
        <Button
          label={t("privacy.bodyDataConsentAccept")}
          onPress={() => grantBodyDataMutation.mutate()}
          disabled={grantBodyDataMutation.isPending}
          style={styles.consentButton}
        />
      </View>
    </View>
  );

  const addForm = (
    <View>
      <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.recordMeasurement")}</Text>
      <View style={styles.wheelRow}>
        <View style={styles.wheelColumn}>
          <Text style={[styles.wheelLabel, { color: tokens.textSecondary }]}>{t("profile.weightKg")}</Text>
          <WheelPicker value={weightKg ?? defaultWeightKg} onChange={setWeightKg} min={30} max={200} step={0.5} unit={t("units.kg")} />
        </View>
        <View style={styles.wheelColumn}>
          <Text style={[styles.wheelLabel, { color: tokens.textSecondary }]}>{t("profile.heightCm")}</Text>
          <WheelPicker value={heightCm ?? defaultHeightCm} onChange={setHeightCm} min={100} max={220} step={1} unit={t("units.cm")} />
        </View>
      </View>
      <StatusButton
        testID="record-measurement"
        fullWidth
        status={recordStatus}
        icon="add"
        label={t("profile.recordMeasurement")}
        loadingLabel={t("common.saving")}
        successLabel={t("common.saved")}
        errorLabel={t("common.retry")}
        onPress={() => {
          setRecordedAt(Date.now());
          recordMutation.mutate({ weightKg: weightKg ?? defaultWeightKg, heightCm: heightCm ?? defaultHeightCm });
        }}
        style={styles.addButton}
      />
    </View>
  );

  return (
    <View style={styles.container}>
      <FadeSlideIn index={0}>
        <View style={[styles.subTabsBar, { backgroundColor: tokens.surfaceSecondary }]}>
          {(["mesures", "progression", "historique"] as SubTab[]).map((tab) => {
            const active = subTab === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setSubTab(tab)}
                style={[styles.subTab, active && { backgroundColor: tokens.surface }]}>
                <Text style={{ color: active ? tokens.textPrimary : tokens.textSecondary, fontSize: 13, fontWeight: active ? "600" : "400" }}>
                  {t(`profile.measurementsSubTab${tab.charAt(0).toUpperCase()}${tab.slice(1)}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </FadeSlideIn>

      {subTab === "mesures" && (
        <>
          <FadeSlideIn index={1}>
            {latest ? (
              <View style={[styles.summaryCard, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
                <Text style={[styles.summaryDate, { color: tokens.textSecondary }]}>
                  {formatDate(latest.measuredAt, { day: "numeric", month: "long" })},{" "}
                  {formatTime(latest.measuredAt, { hour: "2-digit", minute: "2-digit" })}
                </Text>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryStat}>
                    <Text style={[styles.summaryStatLabel, { color: tokens.textSecondary }]}>{t("profile.measurementsSummaryWeight")}</Text>
                    <Text style={[styles.summaryStatValue, { color: tokens.textPrimary }]}>{latest.weightKg != null ? `${formatDecimal(latest.weightKg)} ${i18n.t("units.kg")}` : "—"}</Text>
                    {formatDelta(latest.weightKg, previous?.weightKg ?? null, t("units.kg")) && (
                      <Text style={[styles.summaryStatDelta, { color: tokens.textSecondary }]}>{formatDelta(latest.weightKg, previous?.weightKg ?? null, t("units.kg"))}</Text>
                    )}
                  </View>
                  <View style={styles.summaryStat}>
                    <Text style={[styles.summaryStatLabel, { color: tokens.textSecondary }]}>{t("profile.measurementsSummaryHeight")}</Text>
                    <Text style={[styles.summaryStatValue, { color: tokens.textPrimary }]}>{latest.heightCm != null ? `${formatDecimal(latest.heightCm)} ${i18n.t("units.cm")}` : "—"}</Text>
                  </View>
                  {latest.waistCircumferenceCm != null && (
                    <View style={styles.summaryStat}>
                      <Text style={[styles.summaryStatLabel, { color: tokens.textSecondary }]}>{t("profile.measurementsSummaryWaist")}</Text>
                      <Text style={[styles.summaryStatValue, { color: tokens.textPrimary }]}>{formatDecimal(latest.waistCircumferenceCm)} {t("units.cm")}</Text>
                      {formatDelta(latest.waistCircumferenceCm, previous?.waistCircumferenceCm ?? null, t("units.cm")) && (
                        <Text style={[styles.summaryStatDelta, { color: tokens.textSecondary }]}>
                          {formatDelta(latest.waistCircumferenceCm, previous?.waistCircumferenceCm ?? null, t("units.cm"))}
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

          {chart && (
            <FadeSlideIn index={2}>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.measurementsProgressTitle")}</Text>
              {chart}
            </FadeSlideIn>
          )}

          {chronological.length > 0 && (
            <FadeSlideIn index={3}>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.measurementsRecentTitle")}</Text>
              <View style={{ gap: spacing.sm }}>
                {[...chronological]
                  .reverse()
                  .slice(0, 2)
                  .map((m) => (
                    <View key={m.id} style={[styles.recentRow, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
                      <View style={[styles.recentIcon, { backgroundColor: tokens.surfaceSecondary }]}>
                        <Ionicons name="scale-outline" size={18} color={tokens.textPrimary} />
                      </View>
                      <View style={{ flex: 1, gap: PROFILE_LABEL_GAP }}>
                        <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>
                          {m.weightKg != null ? `${formatDecimal(m.weightKg)} ${i18n.t("units.kg")}` : "—"}
                        </Text>
                        <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
                          {formatDate(m.measuredAt, { weekday: "long", hour: "2-digit", minute: "2-digit" })}
                        </Text>
                      </View>
                    </View>
                  ))}
              </View>
            </FadeSlideIn>
          )}

          <FadeSlideIn index={4}>
            {showConsentPrompt ? (
              consentPrompt
            ) : !showAddForm ? (
              <Button
                label={t("profile.recordMeasurement")}
                onPress={openAddForm}
                disabled={consentsQuery.isLoading}
                style={styles.addButton}
              />
            ) : (
              addForm
            )}
          </FadeSlideIn>
        </>
      )}

      {subTab === "progression" && (
        <FadeSlideIn index={1}>
          {chart ?? <Text style={{ color: tokens.textSecondary }}>{t("profile.measurementsProgressEmpty")}</Text>}
        </FadeSlideIn>
      )}

      {subTab === "historique" && (
        <FadeSlideIn index={1}>
          {historyQuery.data && historyQuery.data.content.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              {historyQuery.data.content.map((m) => (
                <View key={m.id} style={[styles.recentRow, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
                  <View style={[styles.recentIcon, { backgroundColor: tokens.surfaceSecondary }]}>
                    <Ionicons name="scale-outline" size={18} color={tokens.textPrimary} />
                  </View>
                  <View style={{ flex: 1, gap: PROFILE_LABEL_GAP }}>
                    <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>
                      {[m.weightKg != null ? `${formatDecimal(m.weightKg)} ${i18n.t("units.kg")}` : null, m.heightCm != null ? `${formatDecimal(m.heightCm)} ${i18n.t("units.cm")}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                    <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
                      {formatDate(m.measuredAt, { day: "numeric", month: "long", year: "numeric" })}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ color: tokens.textSecondary }}>{t("profile.measurementsSummaryEmpty")}</Text>
          )}
        </FadeSlideIn>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  subTabsBar: { flexDirection: "row", borderRadius: radius.md, padding: spacing.xs, gap: spacing.xs },
  subTab: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: spacing.sm, borderRadius: radius.md },
  summaryCard: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  summaryDate: { fontSize: 12 },
  summaryRow: { flexDirection: "row", justifyContent: "space-between" },
  summaryStat: { gap: PROFILE_LABEL_GAP },
  summaryStatLabel: { fontSize: 12 },
  summaryStatValue: { fontSize: 17, fontWeight: "700" },
  summaryStatDelta: { fontSize: 12 },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  chartCard: { borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING, gap: spacing.sm },
  chartLegendRow: { flexDirection: "row", justifyContent: "space-between" },
  barsRow: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-end", height: 86 },
  bar: { flex: 1, borderRadius: radius.md, minWidth: 4 },
  recentRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING },
  recentIcon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  addButton: { marginTop: spacing.md },
  consentCard: { borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING, gap: spacing.sm },
  consentActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
  consentButton: { flex: 1 },
  wheelRow: { flexDirection: "row", gap: spacing.md },
  wheelColumn: { flex: 1 },
  wheelLabel: { fontSize: 12, marginBottom: spacing.sm },
});
