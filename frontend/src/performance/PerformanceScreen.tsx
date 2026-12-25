import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography, withAlpha } from "@/theme/tokens";
import { EmptyState } from "@/components/EmptyState";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { Button } from "@/components/Button";
import { LoadingState } from "@/components/LoadingState";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { FrequencyStat, FrequencyTicker } from "@/components/FrequencyTicker";
import { Card } from "@/components/Card";
import { SegmentedControl } from "@/components/SegmentedControl";
import { ProgressView } from "./progress/ProgressView";
import { LineChart } from "@/components/LineChart";
import { PROFILE_HEADER_BUTTON_CLEARANCE, ProfileHeaderButton, useHeaderScrollVisibility } from "@/components/ProfileHeaderButton";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { userService } from "@/services/userService";
import { ProgressionMetric, performanceService } from "@/services/performanceService";
import { statisticsService } from "@/services/statisticsService";
import {
  ACHIEVEMENT_CATEGORY_COLORS,
  ACHIEVEMENT_CATEGORY_LABEL_KEYS,
  ACHIEVEMENT_UNIT_KEYS,
  Achievement,
  achievementService,
} from "@/services/achievementService";
import { AchievementIcon } from "@/components/AchievementIcon";
import { SessionDetail, SessionSummary, sessionService } from "@/services/sessionService";
import { formatEstimatedCalories, monthBounds } from "@/utils/calories";
import { AchievementsScreen } from "./AchievementsScreen";
import { MUSCLE_GAUGE_COLORS } from "@/profile/profileDesign";
import { Body3DView } from "@/components/body3d/Body3DView";
import { heatmapColors } from "@/components/body3d/bodyModel";
import { MuscleStatistics } from "@/services/statisticsService";
import { muscleService } from "@/services/muscleService";
import { navigateToWorkouts } from "@/navigation/navigationRef";
import { formatDate, formatDecimal, formatTime } from "@/utils/format";
import i18n from "@/i18n";
import { exerciseDisplayName, muscleDisplayName } from "@/i18n/catalogNames";
import { ON_MEDIA, scrim } from "@/theme/fixedColors";

const METRIC_OPTIONS: { value: ProgressionMetric; labelKey: string; descriptionKey: string; unitKey: string | null }[] = [
  { value: "MAX_EXTERNAL_LOAD_KG", labelKey: "performance.metricMaxExternalLoad", descriptionKey: "performance.metricMaxExternalLoadDescription", unitKey: "units.kg" },
  { value: "MAX_REPETITIONS", labelKey: "performance.metricMaxReps", descriptionKey: "performance.metricMaxRepsDescription", unitKey: null },
  { value: "MAX_DURATION_SECONDS", labelKey: "performance.metricMaxDuration", descriptionKey: "performance.metricMaxDurationDescription", unitKey: "units.second" },
  { value: "VOLUME_EXTERNAL_LOAD_KG", labelKey: "performance.metricVolumeExternal", descriptionKey: "performance.metricVolumeExternalDescription", unitKey: "units.kg" },
  { value: "VOLUME_TOTAL_ESTIMATED_KG", labelKey: "performance.metricVolumeTotal", descriptionKey: "performance.metricVolumeTotalDescription", unitKey: "units.kg" },
  { value: "ESTIMATED_ONE_REP_MAX_KG", labelKey: "performance.metricOneRepMax", descriptionKey: "performance.metricOneRepMaxDescription", unitKey: "units.kg" },
];

// Explicit, real-colored feedback the user asked for: a weight increase reads as a warning
// (red), a decrease as progress (green), same pairing on the Évolution change pill. GYM-229: from
// the theme (tokens.error and tokens.positive) instead of fixed colors, like the trained days of
// the calendar (tokens.positive, was a fixed #5dd39e).
// GYM-189: low end of the muscle heatmap (least worked muscle), a muted warm brown that leads to
// MUSCLE_GAUGE_COLORS[0]; part of the color scale, like the gauges.
const MUSCLE_HEAT_LOW_COLOR = "#5b4a46";

type PerformanceTab = "progress" | "myData" | "activity" | "evolution";

export function PerformanceScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  // GYM-211: the tab opens on Progrès; Mes données, Activité and Évolution stay behind it.
  const [tab, setTab] = useState<PerformanceTab>("progress");
  const [showAchievements, setShowAchievements] = useState(false);
  const [openExercise, setOpenExercise] = useState<{ id: string; name: string } | null>(null);
  const { onScroll, hideProgress, scrolled } = useHeaderScrollVisibility();

  // Landed here from the exercise detail view's "Voir mes performances" button (item 10, see
  // navigateToExercisePerformance) - jump straight to the Évolution sub-tab pre-loaded for that
  // exercise, then clear the param so navigating back here manually doesn't re-trigger it.
  useEffect(() => {
    // GYM-241: « Voir » under the first session in the Home feed opens Mes données.
    if (route.params?.tab === "myData") {
      setTab("myData");
      navigation.setParams({ tab: undefined } as never);
    }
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
    <View testID="performance-screen" style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScrollView
        style={styles.container}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + PROFILE_HEADER_BUTTON_CLEARANCE, paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE }}>
        <FadeSlideIn index={0}>
          <Text style={{ color: tokens.textPrimary, ...typography.largeTitle, marginBottom: spacing.lg }}>
            {t("tabs.performance")}
          </Text>
          <SegmentedControl
            options={[
              { value: "progress" as PerformanceTab, label: t("performance.tabProgress") },
              { value: "myData" as PerformanceTab, label: t("performance.tabMyData") },
              { value: "activity" as PerformanceTab, label: t("performance.tabActivity") },
              { value: "evolution" as PerformanceTab, label: t("performance.tabEvolution") },
            ]}
            value={tab}
            onChange={setTab}
          />
        </FadeSlideIn>

        <View style={{ marginTop: spacing.lg }}>
          {tab === "progress" && <ProgressView />}
          {tab === "myData" && <MyDataTab onViewAllAchievements={() => setShowAchievements(true)} />}
          {tab === "activity" && <ActivityTab onViewAllAchievements={() => setShowAchievements(true)} />}
          {tab === "evolution" && (
            <EvolutionTab initialExerciseId={openExercise?.id ?? null} initialExerciseName={openExercise?.name ?? ""} />
          )}
        </View>
      </ScrollView>

      {/* Rendered last so it paints above the scroll content instead of relying only on zIndex,
          which some RN/platform combinations don't honor against later siblings. */}
      <ProfileHeaderButton hideProgress={hideProgress} scrolled={scrolled} />
    </View>
  );
}

/** WHO adult BMI bands — a standard classification applied to the user's own real weight/height, not a fabricated figure. */
function bmiZoneLabelKey(bmi: number): string {
  if (bmi < 18.5) return "performance.bmiZoneUnderweight";
  if (bmi < 25) return "performance.bmiZoneNormal";
  if (bmi < 30) return "performance.bmiZoneOverweight";
  return "performance.bmiZoneObese";
}

export function MyDataTab({ onViewAllAchievements }: { onViewAllAchievements: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const summaryQuery = useQuery({ queryKey: ["achievements-summary"], queryFn: achievementService.getSummary });
  // GYM-180: every tier, to show how far the next one is on each card (same query as the Succès screen).
  const achievementsQuery = useQuery({ queryKey: ["achievements"], queryFn: achievementService.getAll });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const bodyHistoryQuery = useQuery({ queryKey: ["body-history-mydata"], queryFn: userService.getBodyMeasurementHistory });

  const weightKg = profileQuery.data?.latestWeightKg ?? null;
  const openMeasurements = () => navigation.navigate("Settings", { screen: "ProfileHome", params: { initialTab: "measurements" } });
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
            const isStarter = achievement.category === "STARTER";
            const starter = isStarter ? starterProgressOf(achievementsQuery.data) : null;
            const nextTier = isStarter ? null : nextTierOf(achievement, achievementsQuery.data);
            const progress = starter
              ? starter.done / starter.total
              : nextTier
                ? Math.min(1, nextTier.currentValue / nextTier.threshold)
                : 1;
            const unit = t(ACHIEVEMENT_UNIT_KEYS[achievement.category]);
            // GYM-243: the starter challenge counts its steps done; nothing is shown until they are loaded.
            const progressText = isStarter
              ? starter
                ? `${formatDecimal(starter.done)} / ${formatDecimal(starter.total)} ${unit}`
                : null
              : nextTier
                ? `${formatDecimal(nextTier.currentValue)} / ${formatDecimal(nextTier.threshold)} ${unit}`
                : `${formatDecimal(achievement.currentValue)} ${unit}`;
            return (
              <Card key={achievement.code} style={styles.achievementCard}>
                <AchievementIcon category={achievement.category} tier={achievement.tier} unlocked size={44} />
                <View style={styles.achievementBody}>
                  <View style={styles.achievementTitleRow}>
                    <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "600", flex: 1 }} numberOfLines={1}>
                      {t(ACHIEVEMENT_CATEGORY_LABEL_KEYS[achievement.category])}
                    </Text>
                    <Text style={{ color: categoryColor, ...typography.caption, fontWeight: "600" }}>
                      {t(`achievements.tier${achievement.tier}`)}
                    </Text>
                  </View>
                  {/* Progress toward the next tier; a category already at its last tier shows a full bar. */}
                  <View style={[styles.achievementTrack, { backgroundColor: tokens.surfaceSecondary }]}>
                    <View style={[styles.achievementFill, { backgroundColor: categoryColor, width: `${progress * 100}%` }]} />
                  </View>
                  {progressText !== null && (
                    <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{progressText}</Text>
                  )}
                </View>
              </Card>
            );
          })
        ) : (
          <InlineEmptyState
            testID="my-data-achievements-empty"
            icon="ribbon-outline"
            message={t("performance.myDataAchievementsEmpty")}
            actionLabel={t("home.streakLogToday")}
            onAction={() => navigation.navigate("Workouts")}
          />
        )}
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{t("performance.myDataMeasurements")}</Text>
          {weightKg != null && (
            <Button
              testID="my-data-update"
              compact
              variant="secondary"
              label={t("performance.myDataUpdate")}
              onPress={openMeasurements}
            />
          )}
        </View>
        {weightKg == null ? (
          <Card>
            <InlineEmptyState
              testID="my-data-measurements-empty"
              icon="scale-outline"
              message={t("performance.myDataMeasurementsEmpty")}
              actionLabel={t("performance.myDataMeasurementsAdd")}
              onAction={openMeasurements}
            />
          </Card>
        ) : (
        <View style={styles.metricsRow}>
          <View style={[styles.metricCard, { backgroundColor: tokens.surface }]}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.myDataWeight")}</Text>
            <Text style={{ color: tokens.textPrimary, ...typography.title, marginTop: 4 }}>
              {formatDecimal(weightKg)} {t("units.kg")}
            </Text>
            {weightDeltaKg != null && (
              <Text
                style={{
                  color: weightDeltaKg > 0 ? tokens.error : weightDeltaKg < 0 ? tokens.positive : tokens.textSecondary,
                  ...typography.caption,
                  marginTop: 4,
                }}>
                {weightDeltaKg > 0 ? "+" : weightDeltaKg < 0 ? "−" : ""}
                {formatDecimal(Math.abs(weightDeltaKg))} {t("units.kg")} {t("performance.myDataWeightDeltaMonth")}
              </Text>
            )}
          </View>
          <View style={[styles.metricCard, { backgroundColor: tokens.surface }]}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.myDataBmi")}</Text>
            <Text style={{ color: tokens.textPrimary, ...typography.title, marginTop: 4 }}>
              {bmi != null ? formatDecimal(bmi) : "—"}
            </Text>
            {bmi != null && (
              <Text style={{ color: tokens.textSecondary, ...typography.caption, marginTop: 4 }}>{t(bmiZoneLabelKey(bmi))}</Text>
            )}
          </View>
        </View>
        )}
      </FadeSlideIn>
    </>
  );
}

/** GYM-180: the first locked tier of the same category, or null when every tier is unlocked or not loaded yet. */
function nextTierOf(unlocked: Achievement, all: Achievement[] | undefined): Achievement | null {
  if (!all) return null;
  return (
    all
      .filter((a) => a.category === unlocked.category && !a.unlocked)
      .sort((a, b) => a.threshold - b.threshold)[0] ?? null
  );
}

/** GYM-243: starter steps done out of all of them, or null while the achievements are not loaded. */
export function starterProgressOf(all: Achievement[] | undefined): { done: number; total: number } | null {
  const starters = (all ?? []).filter((a) => a.category === "STARTER");
  if (starters.length === 0) return null;
  return { done: starters.filter((a) => a.unlocked).length, total: starters.length };
}

/** " kg" for the chart's value labels, "" for a count. */
function chartUnit(unitKey: string | null, t: (key: string) => string): string {
  return unitKey ? ` ${t(unitKey)}` : "";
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
  if (hours === 0) return `${minutes} ${i18n.t("units.min")}`;
  return `${hours} ${i18n.t("units.hour")} ${String(minutes).padStart(2, "0")}`;
}

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function ActivityTab({ onViewAllAchievements }: { onViewAllAchievements: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const [monthOffset, setMonthOffset] = useState(0);
  // The day the user tapped in the calendar (item 12/13) - null means no day selected, so the
  // detail list below the calendar stays hidden. Cleared whenever the visible month changes so a
  // stale selection from a previous month can't linger.
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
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
  const monthBoundsValue = monthBounds(year, month);
  const monthCaloriesQuery = useQuery({
    queryKey: ["calorie-statistics", monthBoundsValue.from, monthBoundsValue.to],
    queryFn: () => sessionService.getCalorieStatistics(monthBoundsValue.from, monthBoundsValue.to),
  });
  const monthCalories = formatEstimatedCalories(monthCaloriesQuery.data?.estimatedCalories);
  const dayQuery = useQuery({
    queryKey: ["session-day", selectedDate],
    queryFn: () => sessionService.getSessionsForDay(selectedDate as string),
    enabled: !!selectedDate,
  });
  const selectedDateLabel = selectedDate
    ? formatDate(`${selectedDate}T00:00:00`, { day: "numeric", month: "long" })
    : "";
  // Item 15: from the day-detail list, view a session's full detail, permanently delete it, or
  // exclude it from the calendar/frequency/stats without deleting it (reuses the CANCELLED
  // session status - see WorkoutSessionService.excludeFromStats on the backend - so the row and
  // its sets stay in the database, just out of every COMPLETED-only aggregate).
  const [detailSessionId, setDetailSessionId] = useState<string | null>(null);

  const invalidateAfterSessionChange = () => {
    queryClient.invalidateQueries({ queryKey: ["session-day"] });
    queryClient.invalidateQueries({ queryKey: ["session-calendar"] });
    queryClient.invalidateQueries({ queryKey: ["session-calendar-summary"] });
    queryClient.invalidateQueries({ queryKey: ["session-frequency"] });
  };
  const deleteSessionMutation = useMutation({
    mutationFn: (sessionId: string) => sessionService.remove(sessionId),
    onSuccess: invalidateAfterSessionChange,
  });
  const excludeSessionMutation = useMutation({
    mutationFn: (sessionId: string) => sessionService.excludeFromStats(sessionId),
    onSuccess: invalidateAfterSessionChange,
  });

  const confirmSessionAction = (session: SessionSummary) => {
    showAlert(session.workoutName, t("performance.activityDayMenuMessage"), [
      { text: t("workouts.back"), style: "cancel" },
      { text: t("performance.activityDayMenuView"), onPress: () => setDetailSessionId(session.id) },
      {
        text: t("performance.activityDayMenuExclude"),
        onPress: () =>
          showAlert(
            t("performance.activityDayExcludeConfirmTitle"),
            t("performance.activityDayExcludeConfirmMessage"),
            [
              { text: t("workouts.back"), style: "cancel" },
              {
                text: t("performance.activityDayExcludeConfirmAction"),
                onPress: () => excludeSessionMutation.mutate(session.id),
              },
            ],
          ),
      },
      {
        text: t("performance.activityDayMenuDelete"),
        style: "destructive",
        onPress: () =>
          showAlert(
            t("performance.activityDayDeleteConfirmTitle"),
            t("performance.activityDayDeleteConfirmMessage"),
            [
              { text: t("workouts.back"), style: "cancel" },
              {
                text: t("performance.activityDayDeleteConfirmAction"),
                style: "destructive",
                onPress: () => deleteSessionMutation.mutate(session.id),
              },
            ],
          ),
      },
    ]);
  };
  const frequencyQuery = useQuery({ queryKey: ["session-frequency"], queryFn: sessionService.getFrequency });
  const noSessionYet =
    !!frequencyQuery.data && frequencyQuery.data.thisYearCount === 0 && frequencyQuery.data.averagePerWeek === 0;
  const frequencyStats: FrequencyStat[] = frequencyQuery.data
    ? [
        { label: t("performance.frequencyWeek"), value: t("performance.frequencyCount", { count: frequencyQuery.data.thisWeekCount }) },
        { label: t("performance.frequencyMonth"), value: t("performance.frequencyCount", { count: frequencyQuery.data.thisMonthCount }) },
        { label: t("performance.frequencyYear"), value: t("performance.frequencyCount", { count: frequencyQuery.data.thisYearCount }) },
        { label: t("performance.frequencyAveragePerWeek"), value: formatDecimal(frequencyQuery.data.averagePerWeek) },
      ]
    : [];

  return (
    <>
      <FadeSlideIn index={0}>
        <Card onPress={onViewAllAchievements} style={styles.achievementsAccessCard}>
          <View style={[styles.achievementBadge, { backgroundColor: tokens.categorical[1], width: 42, height: 42, borderRadius: radius.pill }]}>
            <Ionicons name="trophy" size={22} color={ON_MEDIA} />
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
          selectedDate={selectedDate}
          onSelectDay={(dateKey) => setSelectedDate((current) => (current === dateKey ? null : dateKey))}
          onPrevMonth={() => {
            setMonthOffset((o) => o - 1);
            setSelectedDate(null);
          }}
          onNextMonth={() => {
            setMonthOffset((o) => o + 1);
            setSelectedDate(null);
          }}
        />
      </FadeSlideIn>

      {selectedDate && (
        <FadeSlideIn index={2}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary, marginBottom: spacing.sm, textTransform: "capitalize" }]}>
            {t("performance.activityDayTitle", { date: selectedDateLabel })}
          </Text>
          {dayQuery.isLoading ? (
            <LoadingState />
          ) : (dayQuery.data ?? []).length === 0 ? (
            <InlineEmptyState icon="calendar-outline" message={t("performance.activityDayEmpty")} />
          ) : (
            (dayQuery.data ?? []).map((session) => {
              const durationMinutes =
                session.endedAt != null
                  ? Math.max(0, Math.round((new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()) / 60000))
                  : null;
              return (
                <Card key={session.id} onPress={() => setDetailSessionId(session.id)} style={styles.dayCard}>
                  <View style={[styles.achievementBadge, { backgroundColor: tokens.categorical[0], width: 36, height: 36, borderRadius: radius.pill }]}>
                    <Ionicons name="barbell" size={18} color={ON_MEDIA} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }}>{session.workoutName}</Text>
                    <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                      {formatTime(session.startedAt, { hour: "2-digit", minute: "2-digit" })}
                      {durationMinutes != null ? ` · ${formatDuration(durationMinutes)}` : ""}
                    </Text>
                  </View>
                  {/* "consulter/exclure/supprimer" (item 15) - same ellipsis-menu pattern as the
                      session-exercise card's own "..." button, nested inside the card's own
                      onPress Pressable so tapping it doesn't also open the detail view. */}
                  <Pressable onPress={() => confirmSessionAction(session)} hitSlop={8} style={styles.dayCardMenuButton}>
                    <Ionicons name="ellipsis-horizontal" size={18} color={tokens.textSecondary} />
                  </Pressable>
                </Card>
              );
            })
          )}
        </FadeSlideIn>
      )}

      {/* GYM-229: no session at all yet: one invitation instead of « 0 séance » everywhere. */}
      {noSessionYet ? (
        <FadeSlideIn index={3}>
          <Card>
            <InlineEmptyState
              testID="activity-empty"
              icon="calendar-outline"
              message={t("performance.activityEmpty")}
              actionLabel={t("home.streakLogToday")}
              onAction={() => navigateToWorkouts()}
            />
          </Card>
        </FadeSlideIn>
      ) : (
      <>
      <FadeSlideIn index={3}>
        <FrequencyTicker stats={frequencyStats} />
      </FadeSlideIn>

      <FadeSlideIn index={4}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary, marginBottom: spacing.sm, marginTop: spacing.lg }]}>
          {t("performance.calendarThisMonth")}
        </Text>
        <View style={styles.statsColumn}>
          <View style={[styles.statCard, { backgroundColor: tokens.surface, borderTopColor: tokens.categorical[0] }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{monthSummaryQuery.data?.sessionsCount ?? "—"}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.calendarSessions")}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: tokens.surface, borderTopColor: tokens.categorical[1] }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>
              {monthSummaryQuery.data ? formatDuration(monthSummaryQuery.data.totalDurationMinutes) : "—"}
            </Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.calendarDuration")}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: tokens.surface, borderTopColor: tokens.categorical[2] }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{monthSummaryQuery.data?.activeWeeksCount ?? "—"}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.calendarActiveWeeks")}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: tokens.surface, borderTopColor: tokens.categorical[3] }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>
              {monthCalories != null ? t("performance.estimatedCaloriesValue", { value: monthCalories }) : "—"}
            </Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.calendarCalories")}</Text>
          </View>
        </View>
      </FadeSlideIn>
      </>
      )}

      <SessionDetailModal sessionId={detailSessionId} onClose={() => setDetailSessionId(null)} />
    </>
  );
}

/** Read-only "consulter le workout" view for one past session - every exercise and its logged
 * sets, opened from a day-detail card (item 15). No editing here; delete/exclude live in the
 * card's own "..." menu so this stays purely a viewer. */
function SessionDetailModal({ sessionId, onClose }: { sessionId: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  const detailQuery = useQuery({
    queryKey: ["session-detail", sessionId],
    queryFn: () => sessionService.getDetail(sessionId as string),
    enabled: !!sessionId,
  });
  const session: SessionDetail | undefined = detailQuery.data;

  return (
    <Modal visible={!!sessionId} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.modalCard, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          <View style={styles.modalHeaderRow}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary, flex: 1 }]} numberOfLines={1}>
              {session?.workoutName ?? ""}
            </Text>
            <Pressable onPress={onClose} hitSlop={8} style={[styles.closeButton, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name="close" size={16} color={tokens.textPrimary} />
            </Pressable>
          </View>

          {session && (
            <Text style={{ color: tokens.textSecondary, ...typography.caption, marginBottom: spacing.sm }}>
              {formatDate(session.startedAt, { day: "numeric", month: "long", year: "numeric" })}
              {" · "}
              {formatTime(session.startedAt, { hour: "2-digit", minute: "2-digit" })}
              {formatEstimatedCalories(session.estimatedCalories) != null
                ? ` · ${t("performance.sessionEstimatedCalories", { value: formatEstimatedCalories(session.estimatedCalories) })}`
                : ""}
            </Text>
          )}

          <ScrollView style={styles.modalResults}>
            {detailQuery.isLoading && <LoadingState />}
            {session && session.exercises.length === 0 && <EmptyState message={t("performance.activityDayDetailEmpty")} />}
            {session?.exercises.map((exercise) => (
              <View key={exercise.sessionExerciseId} style={styles.detailExerciseBlock}>
                <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }}>{exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName)}</Text>
                {exercise.sets.map((set, index) => (
                  <Text key={set.id} style={{ color: tokens.textSecondary, ...typography.caption, marginTop: 2 }}>
                    {t("performance.activityDaySetIndex", { index: index + 1 })} · {formatSetSummary(set, t)}
                  </Text>
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function formatSetSummary(set: SessionDetail["exercises"][number]["sets"][number], t: (key: string, options?: Record<string, unknown>) => string): string {
  const parts: string[] = [];
  if (set.externalLoadKg != null) parts.push(`${formatSetNumber(set.externalLoadKg)} ${i18n.t("units.kg")}`);
  if (set.repetitions != null) parts.push(t("performance.activityDaySetReps", { count: set.repetitions }));
  else if (set.durationSeconds != null) parts.push(t("performance.activityDaySetDuration", { seconds: set.durationSeconds }));
  return parts.length > 0 ? parts.join(" · ") : t("performance.activityDaySetEmpty");
}

function formatSetNumber(value: number): string {
  return formatDecimal(value);
}

function CalendarGrid({
  year,
  month,
  daysWithSession,
  selectedDate,
  onSelectDay,
  onPrevMonth,
  onNextMonth,
}: {
  year: number;
  month: number;
  daysWithSession: Set<string>;
  selectedDate: string | null;
  onSelectDay: (dateKey: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7; // Monday = 0
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  const monthLabel = formatDate(new Date(year, month - 1, 1), { month: "long", year: "numeric" });
  const today = todayKey();

  return (
    <Card>
      <View style={styles.calendarHeader}>
        <Pressable onPress={onPrevMonth} accessibilityRole="button" accessibilityLabel={t("performance.previousMonth")} style={styles.monthNav}>
          <Ionicons name="chevron-back" size={20} color={tokens.textPrimary} />
        </Pressable>
        <Text style={{ color: tokens.textPrimary, fontWeight: "600", textTransform: "capitalize" }}>{monthLabel}</Text>
        <Pressable onPress={onNextMonth} accessibilityRole="button" accessibilityLabel={t("performance.nextMonth")} style={styles.monthNav}>
          <Ionicons name="chevron-forward" size={20} color={tokens.textPrimary} />
        </Pressable>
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
          const isSelected = dateKey != null && dateKey === selectedDate;
          return (
            <View key={index} style={styles.calendarCell}>
              {day != null && (
                <Pressable
                  onPress={() => onSelectDay(dateKey as string)}
                  hitSlop={4}
                  style={[
                    styles.calendarDay,
                    isToday && { backgroundColor: tokens.accent },
                    hasSession && !isToday && { borderWidth: 1.5, borderColor: tokens.positive },
                    isSelected && !isToday && { backgroundColor: tokens.accentSubtle },
                    isSelected && { borderWidth: 1.5, borderColor: tokens.textPrimary },
                  ]}>
                  <Text style={{ color: isToday ? tokens.onAccent : tokens.textPrimary, fontSize: 13 }}>{day}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
      <View style={styles.calendarLegend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { borderColor: tokens.positive, backgroundColor: "transparent" }]} />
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
  const navigation = useNavigation<any>();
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
    exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName).toLowerCase().includes(searchText.trim().toLowerCase())
  );
  const progressionQuery = useQuery({
    queryKey: ["evolution-progression", selectedExerciseId, metric],
    queryFn: () => performanceService.getProgression(selectedExerciseId as string, metric, "ALL"),
    enabled: !!selectedExerciseId,
  });
  // Per-exercise level (Besoin.txt section 9), computed by the backend: only displayed here.
  const exerciseLevelQuery = useQuery({
    queryKey: ["exercise-level", selectedExerciseId],
    queryFn: () => performanceService.getExerciseLevel(selectedExerciseId as string),
    enabled: !!selectedExerciseId,
  });
  // Scoped to the last 30 days per the product request ("les 3 muscles les plus ciblés ces 30
  // derniers jours") - the backend also serves an all-time view, not used here.
  const [body3DVisible, setBody3DVisible] = useState(false);
  const muscleStatsQuery = useQuery({
    queryKey: ["muscle-statistics", 30],
    queryFn: () => statisticsService.getMuscleStatistics(30),
  });

  const selectedMetricOption = METRIC_OPTIONS.find((option) => option.value === metric)!;

  const chartPoints = selectedExerciseId
    ? (progressionQuery.data ?? []).map((p) => ({
        value: p.value,
        date: new Date(p.sessionStartedAt),
      }))
    : (bodyHistoryQuery.data?.content ?? [])
        .filter((m) => m.weightKg != null)
        .map((m) => ({
          value: m.weightKg as number,
          date: new Date(m.measuredAt),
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
                {selectedExerciseId ? t(selectedMetricOption.labelKey) : t("performance.evolutionWeightMetric")}
              </Text>
              {/* Body weight has a single metric: no chevron, nothing to open. */}
              {selectedExerciseId && (
                <Ionicons name={metricPickerOpen ? "chevron-up" : "chevron-down"} size={16} color={tokens.textSecondary} />
              )}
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
                    setSelectedExerciseName(exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName));
                    setSearchText("");
                    setExercisePickerOpen(false);
                  }}
                  style={styles.pickerRow}>
                  <Text style={{ color: tokens.textPrimary }}>{exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName)}</Text>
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
                  { backgroundColor: withAlpha(changePct >= 0 ? tokens.positive : tokens.error, 0x22 / 255) },
                ]}>
                <Text style={{ color: changePct >= 0 ? tokens.positive : tokens.error, ...typography.caption }}>
                  {changePct > 0 ? "+" : ""}
                  {formatDecimal(changePct)} %
                </Text>
              </View>
            )}
          </View>
          {chartPoints.length >= 2 ? (
            <LineChart points={chartPoints} unit={chartUnit(selectedExerciseId ? selectedMetricOption.unitKey : "units.kg", t)} />
          ) : (
            <InlineEmptyState
              testID="evolution-chart-empty"
              icon="analytics-outline"
              message={t("performance.evolutionNoData")}
              actionLabel={selectedExerciseId ? t("home.streakLogToday") : t("performance.myDataMeasurementsAdd")}
              onAction={() =>
                selectedExerciseId
                  ? navigateToWorkouts()
                  : navigation.navigate("Settings", { screen: "ProfileHome", params: { initialTab: "measurements" } })
              }
            />
          )}
        </Card>
      </FadeSlideIn>

      {selectedExerciseId && exerciseLevelQuery.data && (
        <FadeSlideIn index={2}>
          <Card>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.exerciseLevelTitle")}</Text>
            {exerciseLevelQuery.data.level ? (
              <>
                <Text style={{ color: tokens.textPrimary, ...typography.headline, marginTop: 2 }}>
                  {t(`performance.exerciseLevel${exerciseLevelQuery.data.level}`)}
                </Text>
                {exerciseLevelQuery.data.basis && exerciseLevelQuery.data.value != null && (
                  <Text style={{ color: tokens.textSecondary, ...typography.caption, marginTop: 2 }}>
                    {t(`performance.exerciseLevelBasis${exerciseLevelQuery.data.basis}`, {
                      value:
                        exerciseLevelQuery.data.basis === "RELATIVE_STRENGTH"
                          ? formatDecimal(exerciseLevelQuery.data.value, 2)
                          : String(Math.round(exerciseLevelQuery.data.value)),
                    })}
                  </Text>
                )}
                <Text style={{ color: tokens.textTertiary, ...typography.caption, marginTop: 2 }}>
                  {t("performance.exerciseLevelEstimate")}
                </Text>
              </>
            ) : (
              <Text style={{ color: tokens.textSecondary, marginTop: spacing.xs }}>
                {t(`performance.exerciseLevelUnavailable${exerciseLevelQuery.data.unavailableReason ?? "NO_DATA"}`)}
              </Text>
            )}
          </Card>
        </FadeSlideIn>
      )}

      <FadeSlideIn index={3}>
        <Card>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary, marginTop: 0 }]}>{t("performance.muscleAnalysis")}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.muscleAnalysisLast30Days")}</Text>
          </View>
          {muscleStatsQuery.data && muscleStatsQuery.data.length > 0 ? (
            <View style={styles.muscleAnalysisRow}>
              <Pressable
                onPress={() => setBody3DVisible(true)}
                accessibilityRole="button"
                accessibilityLabel={t("body3d.open")}
                style={[styles.silhouetteBox, { backgroundColor: tokens.surfaceSecondary }]}>
                <Ionicons name="body-outline" size={40} color={tokens.textSecondary} />
                <Text style={{ color: tokens.accent, ...typography.caption, marginTop: spacing.xs }}>{t("body3d.badge")}</Text>
              </Pressable>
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
                          <Text style={{ color: tokens.textPrimary, ...typography.caption }}>{muscleDisplayName(stat.muscleCode, stat.muscleName)}</Text>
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
            <EmptyState
              icon="body-outline"
              message={t("performance.noMuscleDataYet")}
              actionLabel={t("home.streakLogToday")}
              onAction={() => navigateToWorkouts()}
            />
          )}
        </Card>
      </FadeSlideIn>

      <Muscle3DModal
        visible={body3DVisible}
        stats={muscleStatsQuery.data ?? []}
        onClose={() => setBody3DVisible(false)}
      />

    </>
  );
}

/**
 * KAN-71: 30-day muscle analysis on the 3D model. Each muscle is colored by its weighted volume
 * (busiest = MUSCLE_GAUGE_COLORS[0], same scale as the gauges), tapping one shows its numbers.
 */
function Muscle3DModal({
  visible,
  stats,
  onClose,
}: {
  visible: boolean;
  stats: MuscleStatistics[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll, enabled: visible });

  const colors = React.useMemo(
    () =>
      heatmapColors(
        Object.fromEntries(stats.map((stat) => [stat.muscleCode, stat.weightedVolumeKg])),
        MUSCLE_HEAT_LOW_COLOR,
        MUSCLE_GAUGE_COLORS[0],
      ),
    [stats],
  );

  const selectedStat = stats.find((stat) => stat.muscleCode === selectedCode);
  const selectedName =
    selectedCode === null
      ? null
      : muscleDisplayName(selectedCode, selectedStat?.muscleName ?? musclesQuery.data?.find((muscle) => muscle.code === selectedCode)?.name);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          <View style={styles.modalHeaderRow}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{t("performance.muscleAnalysis")}</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t("body3d.close")}
              style={[styles.closeButton, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name="close" size={18} color={tokens.textPrimary} />
            </Pressable>
          </View>
          {visible && (
            <Body3DView colors={colors} selectedCode={selectedCode} onSelect={setSelectedCode} height={340} />
          )}
          <View style={{ minHeight: 44, marginTop: spacing.sm }}>
            {selectedCode ? (
              <>
                <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{selectedName}</Text>
                <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                  {selectedStat
                    ? t("body3d.muscleStats", {
                        sessions: selectedStat.sessionsCount,
                        sets: selectedStat.setsCount,
                        volume: Math.round(selectedStat.weightedVolumeKg),
                      })
                    : t("body3d.muscleNotWorked")}
                </Text>
              </>
            ) : (
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("performance.muscleAnalysisLast30Days")}</Text>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  label: {
    fontSize: typography.caption.fontSize,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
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
  input: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: typography.body.fontSize },
  filterRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.sm },
  achievementCard: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  achievementBody: { flex: 1, gap: 6 },
  achievementTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  achievementTrack: { height: 4, borderRadius: radius.pill, overflow: "hidden" },
  achievementFill: { height: "100%", borderRadius: radius.pill },
  achievementBadge: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  achievementsAccessCard: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  dayCard: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  dayCardMenuButton: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  modalOverlay: { flex: 1, backgroundColor: scrim(0.5), justifyContent: "center", alignItems: "center" },
  modalCard: { width: "88%", maxHeight: "75%", borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg },
  modalHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xs },
  closeButton: { width: 30, height: 30, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  modalResults: { marginBottom: spacing.sm },
  detailExerciseBlock: { marginBottom: spacing.md },
  metricsRow: { flexDirection: "row", gap: spacing.sm },
  metricCard: { flex: 1, borderRadius: radius.lg, padding: spacing.md },
  statsColumn: { gap: spacing.sm },
  // GYM-229: a colored line on top of each figure of the month (categorical palette).
  statCard: { borderTopWidth: 3, borderRadius: radius.md, padding: spacing.md },
  monthNav: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  calendarHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm },
  weekdayRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.xs },
  weekdayLabel: { width: "14.28%", textAlign: "center", fontSize: typography.caption.fontSize },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarCell: { width: "14.28%", alignItems: "center", paddingVertical: 4 },
  calendarDay: { width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  calendarLegend: { flexDirection: "row", gap: spacing.md, marginTop: spacing.sm },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 7, height: 7, borderRadius: radius.pill, borderWidth: 1.5 },
  changePill: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  muscleBarLabelRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  muscleBarTrack: { height: 6, borderRadius: radius.pill, overflow: "hidden" },
  muscleBarFill: { height: 6, borderRadius: radius.pill },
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
