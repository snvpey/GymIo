import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { SegmentedControl } from "@/components/SegmentedControl";
import { LineChart } from "@/components/LineChart";
import { PROFILE_HEADER_BUTTON_CLEARANCE, ProfileHeaderButton } from "@/components/ProfileHeaderButton";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { userService } from "@/services/userService";
import { betaService } from "@/services/betaService";
import { BetaBadge } from "@/components/BetaBadge";
import { exerciseService } from "@/services/exerciseService";
import { ProgressionMetric, performanceService } from "@/services/performanceService";
import { statisticsService } from "@/services/statisticsService";
import { ACHIEVEMENT_CATEGORY_COLORS, ACHIEVEMENT_CATEGORY_LABEL_KEYS, achievementService } from "@/services/achievementService";
import { sessionService } from "@/services/sessionService";
import { AchievementsScreen } from "./AchievementsScreen";
import { MUSCLE_GAUGE_COLORS } from "@/profile/profileDesign";

const METRIC_OPTIONS: { value: ProgressionMetric; labelKey: string; descriptionKey: string; unit: string }[] = [
  { value: "MAX_EXTERNAL_LOAD_KG", labelKey: "performance.metricMaxExternalLoad", descriptionKey: "performance.metricMaxExternalLoadDescription", unit: " kg" },
  { value: "MAX_REPETITIONS", labelKey: "performance.metricMaxReps", descriptionKey: "performance.metricMaxRepsDescription", unit: "" },
  { value: "MAX_DURATION_SECONDS", labelKey: "performance.metricMaxDuration", descriptionKey: "performance.metricMaxDurationDescription", unit: " s" },
  { value: "VOLUME_EXTERNAL_LOAD_KG", labelKey: "performance.metricVolumeExternal", descriptionKey: "performance.metricVolumeExternalDescription", unit: " kg" },
  { value: "VOLUME_TOTAL_ESTIMATED_KG", labelKey: "performance.metricVolumeTotal", descriptionKey: "performance.metricVolumeTotalDescription", unit: " kg" },
  { value: "ESTIMATED_ONE_REP_MAX_KG", labelKey: "performance.metricOneRepMax", descriptionKey: "performance.metricOneRepMaxDescription", unit: " kg" },
];

// Explicit, real-colored feedback the user asked for: a weight increase reads as a warning
// (red), a decrease as progress (green) — same pairing used for the Évolution change pill below.
const WEIGHT_GAIN_COLOR = "#FF3B30";
const WEIGHT_LOSS_COLOR = "#34C759";
// The Figma "Performance — Activité" calendar rings trained days in green (#5dd39e), not the
// app's monochrome accent - this is the exact color the user flagged as missing ("plus de
// couleur sur la maquette, ajoute-les"), so it's kept distinct from WEIGHT_LOSS_COLOR even
// though both read as "good news green" for the same reason.
const TRAINED_DAY_COLOR = "#5dd39e";

type PerformanceTab = "myData" | "activity" | "evolution";

export function PerformanceScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const [tab, setTab] = useState<PerformanceTab>("myData");
  const [showAchievements, setShowAchievements] = useState(false);
  const [openExercise, setOpenExercise] = useState<{ id: string; name: string } | null>(null);

  // Landed here from the exercise detail view's "Voir mes performances" button (item 10, see
  // navigateToExercisePerformance) - jump straight to the Évolution sub-tab pre-loaded for that
  // exercise, then clear the param so navigating back here manually doesn't re-trigger it.
  useEffect(() => {
    const openExerciseId = route.params?.openExerciseId as string | undefined;
    const openExerciseName = route.params?.openExerciseName as string | undefined;
    if (openExerciseId) {
      setOpenExercise({ id: openExerciseId, name: openExerciseName ?? "" });
      setTab("evolution");
      navigation.setParams({ openExerciseId: undefined, openExerciseName: undefined } as never);
    }
  }, [route.params, navigation]);

  if (showAchievements) {
    return <AchievementsScreen onBack={() => setShowAchievements(false)} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingTop: insets.top + PROFILE_HEADER_BUTTON_CLEARANCE, paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE }}>
        <FadeSlideIn index={0}>
          <Text style={{ color: tokens.textPrimary, ...typography.largeTitle, marginBottom: spacing.lg }}>
            {t("tabs.performance")}
          </Text>
          <SegmentedControl
            options={[
              { value: "myData" as PerformanceTab, label: t("performance.tabMyData") },
              { value: "activity" as PerformanceTab, label: t("performance.tabActivity") },
              { value: "evolution" as PerformanceTab, label: t("performance.tabEvolution") },
            ]}
            value={tab}
            onChange={setTab}
          />
        </FadeSlideIn>

        <View style={{ marginTop: spacing.lg }}>
          {tab === "myData" && <MyDataTab onViewAllAchievements={() => setShowAchievements(true)} />}
          {tab === "activity" && <ActivityTab onViewAllAchievements={() => setShowAchievements(true)} />}
          {tab === "evolution" && (
            <EvolutionTab initialExerciseId={openExercise?.id ?? null} initialExerciseName={openExercise?.name ?? ""} />
          )}
        </View>
      </ScrollView>

      {/* Rendered last so it paints above the scroll content instead of relying only on zIndex,
          which some RN/platform combinations don't honor against later siblings. */}
      <ProfileHeaderButton />
    </View>
  );
}

const ACHIEVEMENT_UNIT_KEYS: Record<string, string> = {
  WORKOUT_COUNT: "performance.achievementUnitWorkoutCount",
  STREAK_WEEKS: "performance.achievementUnitStreakWeeks",
  EXERCISE_VARIETY: "performance.achievementUnitExerciseVariety",
  BODY_TRACKING: "performance.achievementUnitBodyTracking",
  STRENGTH_VOLUME: "performance.achievementUnitStrengthVolume",
};

/** WHO adult BMI bands — a standard classification applied to the user's own real weight/height, not a fabricated figure. */
function bmiZoneLabelKey(bmi: number): string {
  if (bmi < 18.5) return "performance.bmiZoneUnderweight";
  if (bmi < 25) return "performance.bmiZoneNormal";
  if (bmi < 30) return "performance.bmiZoneOverweight";
  return "performance.bmiZoneObese";
}

function MyDataTab({ onViewAllAchievements }: { onViewAllAchievements: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const summaryQuery = useQuery({ queryKey: ["achievements-summary"], queryFn: achievementService.getSummary });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const bodyHistoryQuery = useQuery({ queryKey: ["body-history-mydata"], queryFn: userService.getBodyMeasurementHistory });

  const weightKg = profileQuery.data?.latestWeightKg ?? null;
  const heightCm = profileQuery.data?.latestHeightCm ?? null;
  const bmi = weightKg != null && heightCm != null ? weightKg / (heightCm / 100) ** 2 : null;

  // Real delta: the most recent measurement at least ~30 days old, compared to the latest one —
  // never a fabricated trend. No such earlier measurement yet → no delta shown.
  const weightDeltaKg = (() => {
    const history = bodyHistoryQuery.data?.content ?? [];
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const priorEntry = history
      .filter((m) => m.weightKg != null && new Date(m.measuredAt).getTime() <= cutoff)
      .sort((a, b) => new Date(b.measuredAt).getTime() - new Date(a.measuredAt).getTime())[0];
    if (!priorEntry || weightKg == null) return null;
    return weightKg - (priorEntry.weightKg as number);
  })();

  return (
    <>
      <FadeSlideIn index={0}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            {t("performance.myDataRecentAchievements")}
          </Text>
          <Pressable onPress={onViewAllAchievements} hitSlop={8}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.myDataViewAll")}</Text>
          </Pressable>
        </View>
        {summaryQuery.data && summaryQuery.data.highestUnlockedPerCategory.length > 0 ? (
          summaryQuery.data.highestUnlockedPerCategory.map((achievement) => {
            const categoryColor = ACHIEVEMENT_CATEGORY_COLORS[achievement.category];
            return (
              <Card key={achievement.code} style={styles.achievementCard}>
                <View style={[styles.achievementBadge, { backgroundColor: `${categoryColor}33` }]}>
                  <Ionicons name="ribbon" size={20} color={categoryColor} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }}>
                    {t(ACHIEVEMENT_CATEGORY_LABEL_KEYS[achievement.category])}
                  </Text>
                  <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                    {achievement.threshold} {t(ACHIEVEMENT_UNIT_KEYS[achievement.category])} · {t(`achievements.tier${achievement.tier}`)}
                  </Text>
                </View>
              </Card>
            );
          })
        ) : (
          <EmptyState message={t("common.empty")} />
        )}
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{t("performance.myDataMeasurements")}</Text>
          <Pressable onPress={() => navigation.navigate("Profile", { screen: "ProfileHome", params: { initialTab: "measurements" } })} hitSlop={8}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.myDataUpdate")}</Text>
          </Pressable>
        </View>
        <View style={styles.metricsRow}>
          <View style={[styles.metricCard, { backgroundColor: tokens.surface }]}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.myDataWeight")}</Text>
            <Text style={{ color: tokens.textPrimary, ...typography.title, marginTop: 4 }}>
              {weightKg != null ? weightKg.toFixed(1).replace(".", ",") : "—"} kg
            </Text>
            {weightDeltaKg != null && (
              <Text
                style={{
                  color: weightDeltaKg > 0 ? WEIGHT_GAIN_COLOR : weightDeltaKg < 0 ? WEIGHT_LOSS_COLOR : tokens.textSecondary,
                  ...typography.caption,
                  marginTop: 4,
                }}>
                {weightDeltaKg > 0 ? "+" : weightDeltaKg < 0 ? "−" : ""}
                {Math.abs(weightDeltaKg).toFixed(1).replace(".", ",")} kg {t("performance.myDataWeightDeltaMonth")}
              </Text>
            )}
          </View>
          <View style={[styles.metricCard, { backgroundColor: tokens.surface }]}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.myDataBmi")}</Text>
            <Text style={{ color: tokens.textPrimary, ...typography.title, marginTop: 4 }}>
              {bmi != null ? bmi.toFixed(1).replace(".", ",") : "—"}
            </Text>
            {bmi != null && (
              <Text style={{ color: tokens.textSecondary, ...typography.caption, marginTop: 4 }}>{t(bmiZoneLabelKey(bmi))}</Text>
            )}
          </View>
        </View>
      </FadeSlideIn>
    </>
  );
}

const WEEKDAY_LABEL_KEYS = [
  "home.weekdayMon",
  "home.weekdayTue",
  "home.weekdayWed",
  "home.weekdayThu",
  "home.weekdayFri",
  "home.weekdaySat",
  "home.weekdaySun",
];

function formatDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return `${hours} h ${String(minutes).padStart(2, "0")}`;
}

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function ActivityTab({ onViewAllAchievements }: { onViewAllAchievements: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [monthOffset, setMonthOffset] = useState(0);
  const summaryQuery = useQuery({ queryKey: ["achievements-summary"], queryFn: achievementService.getSummary });

  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const year = target.getFullYear();
  const month = target.getMonth() + 1;

  const calendarQuery = useQuery({
    queryKey: ["session-calendar", year, month],
    queryFn: () => sessionService.getCalendar(year, month),
  });
  const monthSummaryQuery = useQuery({
    queryKey: ["session-calendar-summary", year, month],
    queryFn: () => sessionService.getCalendarSummary(year, month),
  });

  return (
    <>
      <FadeSlideIn index={0}>
        <Card onPress={onViewAllAchievements} style={styles.achievementsAccessCard}>
          <View style={[styles.achievementBadge, { backgroundColor: tokens.surfaceSecondary, width: 42, height: 42, borderRadius: 21 }]}>
            <Ionicons name="trophy-outline" size={22} color={tokens.textPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t("performance.viewAllAchievements")}</Text>
            {summaryQuery.data && (
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                {summaryQuery.data.totalUnlocked} {t("performance.achievementsSummary")} · {summaryQuery.data.totalCount}
              </Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={20} color={tokens.textSecondary} />
        </Card>
      </FadeSlideIn>
      <FadeSlideIn index={1}>
        <CalendarGrid
          year={year}
          month={month}
          daysWithSession={new Set(calendarQuery.data ?? [])}
          onPrevMonth={() => setMonthOffset((o) => o - 1)}
          onNextMonth={() => setMonthOffset((o) => o + 1)}
        />
      </FadeSlideIn>
      <FadeSlideIn index={2}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary, marginBottom: spacing.sm }]}>
          {t("performance.calendarThisMonth")}
        </Text>
        <View style={styles.statsColumn}>
          <View style={[styles.statCard, { backgroundColor: tokens.surface }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{monthSummaryQuery.data?.sessionsCount ?? "—"}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.calendarSessions")}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: tokens.surface }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>
              {monthSummaryQuery.data ? formatDuration(monthSummaryQuery.data.totalDurationMinutes) : "—"}
            </Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.calendarDuration")}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: tokens.surface }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{monthSummaryQuery.data?.activeWeeksCount ?? "—"}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.calendarActiveWeeks")}</Text>
          </View>
        </View>
      </FadeSlideIn>
    </>
  );
}

function CalendarGrid({
  year,
  month,
  daysWithSession,
  onPrevMonth,
  onNextMonth,
}: {
  year: number;
  month: number;
  daysWithSession: Set<string>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7; // Monday = 0
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  const today = todayKey();

  return (
    <Card>
      <View style={styles.calendarHeader}>
        <Button label="‹" onPress={onPrevMonth} variant="plain" />
        <Text style={{ color: tokens.textPrimary, fontWeight: "600", textTransform: "capitalize" }}>{monthLabel}</Text>
        <Button label="›" onPress={onNextMonth} variant="plain" />
      </View>
      <View style={styles.weekdayRow}>
        {WEEKDAY_LABEL_KEYS.map((key) => (
          <Text key={key} style={[styles.weekdayLabel, { color: tokens.textSecondary }]}>
            {t(key)}
          </Text>
        ))}
      </View>
      <View style={styles.calendarGrid}>
        {cells.map((day, index) => {
          const dateKey = day != null ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` : null;
          const hasSession = dateKey != null && daysWithSession.has(dateKey);
          const isToday = dateKey === today;
          return (
            <View key={index} style={styles.calendarCell}>
              {day != null && (
                <View
                  style={[
                    styles.calendarDay,
                    isToday && { backgroundColor: tokens.accent },
                    hasSession && !isToday && { borderWidth: 1.5, borderColor: TRAINED_DAY_COLOR },
                  ]}>
                  <Text style={{ color: isToday ? tokens.onAccent : tokens.textPrimary, fontSize: 13 }}>{day}</Text>
                </View>
              )}
            </View>
          );
        })}
      </View>
      <View style={styles.calendarLegend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { borderColor: TRAINED_DAY_COLOR, backgroundColor: "transparent" }]} />
          <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.calendarLegendTrained")}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { borderColor: tokens.accent, backgroundColor: tokens.accent }]} />
          <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.calendarLegendToday")}</Text>
        </View>
      </View>
    </Card>
  );
}

function EvolutionTab({
  initialExerciseId = null,
  initialExerciseName = "",
}: {
  initialExerciseId?: string | null;
  initialExerciseName?: string;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [searchText, setSearchText] = useState("");
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [metricPickerOpen, setMetricPickerOpen] = useState(false);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(initialExerciseId);
  const [selectedExerciseName, setSelectedExerciseName] = useState(initialExerciseName);
  const [metric, setMetric] = useState<ProgressionMetric>("MAX_EXTERNAL_LOAD_KG");

  const bodyHistoryQuery = useQuery({
    queryKey: ["body-history-evolution"],
    queryFn: userService.getBodyMeasurementHistory,
    enabled: !selectedExerciseId,
  });
  // Only exercises the user already has recorded performance data for - proposing one whose
  // chart would be empty serves no purpose (see PerformanceExercisesController on the backend).
  const exercisesWithDataQuery = useQuery({
    queryKey: ["exercises-with-data"],
    queryFn: performanceService.getExercisesWithData,
    enabled: exercisePickerOpen,
  });
  const filteredExercisesWithData = (exercisesWithDataQuery.data ?? []).filter((exercise) =>
    exercise.exerciseName.toLowerCase().includes(searchText.trim().toLowerCase())
  );
  const progressionQuery = useQuery({
    queryKey: ["evolution-progression", selectedExerciseId, metric],
    queryFn: () => performanceService.getProgression(selectedExerciseId as string, metric, "ALL"),
    enabled: !!selectedExerciseId,
  });
  // Scoped to the last 30 days per the product request ("les 3 muscles les plus ciblés ces 30
  // derniers jours") - the backend also serves an all-time view, not used here.
  const muscleStatsQuery = useQuery({
    queryKey: ["muscle-statistics", 30],
    queryFn: () => statisticsService.getMuscleStatistics(30),
  });

  const selectedMetricOption = METRIC_OPTIONS.find((option) => option.value === metric)!;

  const chartPoints = selectedExerciseId
    ? (progressionQuery.data ?? []).map((p) => ({
        value: p.value,
        label: new Date(p.sessionStartedAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }),
      }))
    : (bodyHistoryQuery.data?.content ?? [])
        .filter((m) => m.weightKg != null)
        .map((m) => ({
          value: m.weightKg as number,
          label: new Date(m.measuredAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }),
        }))
        .reverse();

  const changePct = (() => {
    if (chartPoints.length < 2) return null;
    const first = chartPoints[0].value;
    const last = chartPoints[chartPoints.length - 1].value;
    if (first === 0) return null;
    return ((last - first) / Math.abs(first)) * 100;
  })();

  return (
    <>
      <FadeSlideIn index={0}>
        <View style={styles.selectorRow}>
          <View style={styles.selectorColumn}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.evolutionExercise")}</Text>
            <Pressable
              onPress={() => {
                setExercisePickerOpen((open) => !open);
                setMetricPickerOpen(false);
              }}
              style={[styles.selectorField, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
              <Text style={{ color: tokens.textPrimary, ...typography.body, fontWeight: "500", flexShrink: 1 }} numberOfLines={1}>
                {selectedExerciseName || t("performance.evolutionWeight")}
              </Text>
              <Ionicons name={exercisePickerOpen ? "chevron-up" : "chevron-down"} size={16} color={tokens.textSecondary} />
            </Pressable>
          </View>
          <View style={styles.selectorColumn}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.evolutionMetric")}</Text>
            <Pressable
              onPress={() => {
                if (!selectedExerciseId) return;
                setMetricPickerOpen((open) => !open);
                setExercisePickerOpen(false);
              }}
              style={[
                styles.selectorField,
                { backgroundColor: tokens.surface, borderColor: tokens.separator },
                !selectedExerciseId && styles.selectorFieldDisabled,
              ]}>
              <Text style={{ color: tokens.textPrimary, ...typography.body, fontWeight: "500", flexShrink: 1 }} numberOfLines={1}>
                {selectedExerciseId ? t(selectedMetricOption.labelKey) : "—"}
              </Text>
              <Ionicons name={metricPickerOpen ? "chevron-up" : "chevron-down"} size={16} color={tokens.textSecondary} />
            </Pressable>
          </View>
        </View>

        {exercisePickerOpen && (
          <View style={[styles.pickerPanel, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
            <TextInput
              style={[styles.pickerSearchInput, { color: tokens.textPrimary, borderColor: tokens.separator }]}
              placeholder={t("performance.evolutionSelectExercise")}
              placeholderTextColor={tokens.textTertiary}
              value={searchText}
              onChangeText={setSearchText}
              autoFocus
            />
            <Pressable
              onPress={() => {
                setSelectedExerciseId(null);
                setSelectedExerciseName("");
                setSearchText("");
                setExercisePickerOpen(false);
              }}
              style={styles.pickerRow}>
              <Text style={{ color: tokens.textPrimary }}>{t("performance.evolutionWeight")}</Text>
            </Pressable>
            {filteredExercisesWithData.length === 0 ? (
              <Text style={{ color: tokens.textSecondary, padding: spacing.sm }}>{t("performance.evolutionNoExerciseWithData")}</Text>
            ) : (
              filteredExercisesWithData.map((exercise) => (
                <Pressable
                  key={exercise.exerciseId}
                  onPress={() => {
                    setSelectedExerciseId(exercise.exerciseId);
                    setSelectedExerciseName(exercise.exerciseName);
                    setSearchText("");
                    setExercisePickerOpen(false);
                  }}
                  style={styles.pickerRow}>
                  <Text style={{ color: tokens.textPrimary }}>{exercise.exerciseName}</Text>
                </Pressable>
              ))
            )}
          </View>
        )}

        {metricPickerOpen && (
          <View style={[styles.pickerPanel, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
            {METRIC_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                onPress={() => {
                  setMetric(option.value);
                  setMetricPickerOpen(false);
                }}
                style={styles.pickerRow}>
                <Text style={{ color: option.value === metric ? tokens.accent : tokens.textPrimary }}>{t(option.labelKey)}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <Card>
          <View style={styles.chartHeaderRow}>
            <View>
              <Text style={{ color: tokens.textPrimary, ...typography.headline }}>
                {selectedExerciseId ? t(selectedMetricOption.labelKey) : t("performance.evolutionWeight")}
              </Text>
              <Text style={{ color: tokens.textSecondary, ...typography.caption, marginTop: 2 }}>
                {selectedExerciseId
                  ? t("performance.evolutionSessionsCountLabel", { count: chartPoints.length })
                  : t("performance.evolutionMeasurementsCountLabel", { count: chartPoints.length })}
              </Text>
            </View>
            {changePct != null && (
              <View
                style={[
                  styles.changePill,
                  { backgroundColor: `${changePct >= 0 ? WEIGHT_LOSS_COLOR : WEIGHT_GAIN_COLOR}22` },
                ]}>
                <Text style={{ color: changePct >= 0 ? WEIGHT_LOSS_COLOR : WEIGHT_GAIN_COLOR, ...typography.caption }}>
                  {changePct > 0 ? "+" : ""}
                  {changePct.toFixed(1).replace(".", ",")} %
                </Text>
              </View>
            )}
          </View>
          {chartPoints.length >= 2 ? (
            <LineChart points={chartPoints} unit={selectedExerciseId ? selectedMetricOption.unit : " kg"} />
          ) : (
            <Text style={{ color: tokens.textSecondary, marginTop: spacing.sm }}>{t("performance.evolutionNoData")}</Text>
          )}
        </Card>
      </FadeSlideIn>

      <FadeSlideIn index={2}>
        <Card>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary, marginTop: 0 }]}>{t("performance.muscleAnalysis")}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.muscleAnalysisLast30Days")}</Text>
          </View>
          {muscleStatsQuery.data && muscleStatsQuery.data.length > 0 ? (
            <View style={styles.muscleAnalysisRow}>
              <View style={[styles.silhouetteBox, { backgroundColor: tokens.surfaceSecondary }]}>
                <Ionicons name="body-outline" size={40} color={tokens.textSecondary} />
              </View>
              <View style={{ flex: 1, gap: spacing.sm }}>
                {(() => {
                  const maxVolume = Math.max(...muscleStatsQuery.data.map((s) => s.weightedVolumeKg), 1);
                  // Backend already sorts by weightedVolumeKg descending, so index 0 is the
                  // most-targeted muscle - MUSCLE_GAUGE_COLORS[0] is the warm red/orange, [1]
                  // and [2] the amber, matching the Figma "Analyse musculaire" gauge coloring
                  // (same constant the Profile section's own gauges will reuse).
                  return muscleStatsQuery.data.slice(0, 3).map((stat, index) => {
                    const pct = Math.round((stat.weightedVolumeKg / maxVolume) * 100);
                    const barColor = MUSCLE_GAUGE_COLORS[index] ?? MUSCLE_GAUGE_COLORS[MUSCLE_GAUGE_COLORS.length - 1];
                    return (
                      <View key={stat.muscleCode}>
                        <View style={styles.muscleBarLabelRow}>
                          <Text style={{ color: tokens.textPrimary, ...typography.caption }}>{stat.muscleName}</Text>
                          <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{pct}%</Text>
                        </View>
                        <View style={[styles.muscleBarTrack, { backgroundColor: tokens.surfaceSecondary }]}>
                          <View style={[styles.muscleBarFill, { backgroundColor: barColor, width: `${pct}%` }]} />
                        </View>
                      </View>
                    );
                  });
                })()}
              </View>
            </View>
          ) : (
            <EmptyState icon="body-outline" message={t("performance.noMuscleDataYet")} />
          )}
        </Card>
      </FadeSlideIn>

      {selectedExerciseId && <BetaAnalysisSection exerciseId={selectedExerciseId} exerciseName={selectedExerciseName} />}
    </>
  );
}

function BetaAnalysisSection({ exerciseId, exerciseName }: { exerciseId: string; exerciseName: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [targetPickerOpen, setTargetPickerOpen] = useState(false);
  const [targetSearchText, setTargetSearchText] = useState("");
  const [targetExerciseId, setTargetExerciseId] = useState<string | null>(null);
  const [targetExerciseName, setTargetExerciseName] = useState("");

  const preferencesQuery = useQuery({ queryKey: ["preferences"], queryFn: userService.getPreferences });
  const betaEnabled = preferencesQuery.data?.betaFeaturesEnabled ?? false;

  const comparisonQuery = useQuery({
    queryKey: ["beta-comparison", exerciseId],
    queryFn: () => betaService.compare(exerciseId),
    enabled: betaEnabled,
  });
  const targetExercisesQuery = useQuery({
    queryKey: ["exercises-estimation-target", targetSearchText],
    queryFn: () => exerciseService.search({ q: targetSearchText || null }),
    enabled: targetPickerOpen,
  });
  const estimationQuery = useQuery({
    queryKey: ["beta-estimation", targetExerciseId],
    queryFn: () => betaService.estimate(targetExerciseId as string),
    enabled: betaEnabled && !!targetExerciseId,
  });

  if (!betaEnabled) {
    return null;
  }

  return (
    <FadeSlideIn index={3}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary, marginTop: 0 }]}>{t("beta.comparisonTitle")}</Text>
        <BetaBadge />
      </View>
      <Card>
        <Text style={{ color: tokens.textSecondary, marginBottom: spacing.sm }}>{exerciseName}</Text>
        {comparisonQuery.data?.sufficientData ? (
          <>
            <View style={styles.row}>
              <Text style={{ color: tokens.textSecondary }}>{t("beta.yourValue")}</Text>
              <Text style={{ color: tokens.textPrimary, fontWeight: "600" }}>{comparisonQuery.data.yourValueKg} kg</Text>
            </View>
            <View style={styles.row}>
              <Text style={{ color: tokens.textSecondary }}>
                {comparisonQuery.data.segmentedBySex ? t("beta.averageSameSex") : t("beta.averageAllUsers")}
              </Text>
              <Text style={{ color: tokens.textPrimary, fontWeight: "600" }}>
                {comparisonQuery.data.averageValueKg} kg ({comparisonQuery.data.sampleSize})
              </Text>
            </View>
          </>
        ) : (
          <Text style={{ color: tokens.textSecondary }}>{t("beta.insufficientData")}</Text>
        )}
        <Text style={{ color: tokens.textTertiary, ...typography.caption, marginTop: spacing.sm }}>{t("beta.comparisonDisclaimer")}</Text>
      </Card>

      <Text style={[styles.sectionTitle, { color: tokens.textPrimary, marginTop: spacing.lg }]}>{t("beta.estimationTitle")}</Text>
      <Card>
        <Pressable
          onPress={() => setTargetPickerOpen((open) => !open)}
          style={[styles.selectorField, { backgroundColor: tokens.groupedBackground, borderColor: tokens.separator }]}>
          <Text style={{ color: tokens.textPrimary, ...typography.body, flexShrink: 1 }} numberOfLines={1}>
            {targetExerciseName || t("beta.selectTargetExercise")}
          </Text>
          <Ionicons name={targetPickerOpen ? "chevron-up" : "chevron-down"} size={16} color={tokens.textSecondary} />
        </Pressable>

        {targetPickerOpen && (
          <View style={[styles.pickerPanel, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
            <TextInput
              style={[styles.pickerSearchInput, { color: tokens.textPrimary, borderColor: tokens.separator }]}
              placeholder={t("performance.evolutionSelectExercise")}
              placeholderTextColor={tokens.textTertiary}
              value={targetSearchText}
              onChangeText={setTargetSearchText}
              autoFocus
            />
            {targetExercisesQuery.data?.content.map((exercise) => (
              <Pressable
                key={exercise.id}
                onPress={() => {
                  setTargetExerciseId(exercise.id);
                  setTargetExerciseName(exercise.name);
                  setTargetSearchText("");
                  setTargetPickerOpen(false);
                }}
                style={styles.pickerRow}>
                <Text style={{ color: tokens.textPrimary }}>{exercise.name}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {targetExerciseId && (
          <View style={{ marginTop: spacing.sm }}>
            {estimationQuery.data?.sufficientData ? (
              <Text style={{ color: tokens.textPrimary }}>
                {t("beta.estimationResult", { value: estimationQuery.data.estimatedOneRepMaxKg })}
              </Text>
            ) : (
              <Text style={{ color: tokens.textSecondary }}>{t("beta.insufficientData")}</Text>
            )}
          </View>
        )}
        <Text style={{ color: tokens.textTertiary, ...typography.caption, marginTop: spacing.sm }}>{t("beta.estimationDisclaimer")}</Text>
      </Card>
    </FadeSlideIn>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  label: {
    fontSize: typography.caption.fontSize,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    textTransform: "uppercase",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  sectionTitle: { ...typography.headline },
  row: { flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.xs },
  input: { borderWidth: 1, borderRadius: 8, padding: spacing.md, fontSize: typography.body.fontSize },
  filterRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.sm },
  achievementCard: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  achievementBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  achievementsAccessCard: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  metricsRow: { flexDirection: "row", gap: spacing.sm },
  metricCard: { flex: 1, borderRadius: radius.lg, padding: spacing.md },
  statsColumn: { gap: spacing.sm },
  statCard: { borderRadius: radius.md, padding: spacing.md },
  calendarHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm },
  weekdayRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.xs },
  weekdayLabel: { width: "14.28%", textAlign: "center", fontSize: typography.caption.fontSize },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarCell: { width: "14.28%", alignItems: "center", paddingVertical: 4 },
  calendarDay: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  calendarLegend: { flexDirection: "row", gap: spacing.md, marginTop: spacing.sm },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 7, height: 7, borderRadius: 4, borderWidth: 1.5 },
  changePill: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  muscleBarLabelRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  muscleBarTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  muscleBarFill: { height: 6, borderRadius: 3 },
  selectorRow: { flexDirection: "row", gap: spacing.sm },
  selectorColumn: { flex: 1, gap: 6 },
  selectorField: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
  },
  selectorFieldDisabled: { opacity: 0.5 },
  pickerPanel: { borderWidth: 1, borderRadius: radius.md, marginTop: spacing.sm, padding: spacing.sm, gap: 2 },
  pickerSearchInput: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.sm },
  pickerRow: { paddingVertical: spacing.sm, paddingHorizontal: spacing.xs },
  chartHeaderRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: spacing.sm },
  muscleAnalysisRow: { flexDirection: "row", gap: 14, alignItems: "stretch" },
  silhouetteBox: { width: 88, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
