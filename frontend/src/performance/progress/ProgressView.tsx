import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { successNotification } from "@/components/motion/haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { useNavigation } from "@react-navigation/native";
import type { TFunction } from "i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { SkeletonBlock } from "@/components/Skeleton";
import { LoadingFallback } from "@/components/LoadingFallback";
import { sessionService } from "@/services/sessionService";
import { userService } from "@/services/userService";
import { NO_GOALS, SessionGoals } from "@/goals/sessionGoals";
import { SessionGoalsEditor } from "@/goals/SessionGoalsEditor";
import { formatDate, formatDecimal } from "@/utils/format";
import { showAlert } from "@/utils/alert";
import {
  ProgressMetric,
  WeekProgress,
  barHeights,
  goalRatio,
  metricValue,
  mondayOf,
  trainingLog,
  trend,
} from "./weeklyProgress";

export const WEEKLY_PROGRESS_KEY = ["performance", "weekly-progress"];
export const SESSION_GOALS_KEY = ["goals"];

const METRICS: { metric: ProgressMetric; labelKey: string }[] = [
  { metric: "sessions", labelKey: "progress.metricSessions" },
  { metric: "duration", labelKey: "progress.metricDuration" },
  { metric: "volume", labelKey: "progress.metricVolume" },
];

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const CHART_HEIGHT = 96;
const RING_SIZE = 88;
const RING_STROKE = 9;

/**
 * Progrès (GYM-211), first screen of the Performance tab, inspired by Strava's You > Progress: the
 * current week with a 12-week chart, the weekly goal as a ring, the training log of this week and
 * the previous one, and the trends. A week before the account shows no bar, never 0.
 */
export function ProgressView() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [goalsOpen, setGoalsOpen] = useState(false);
  const navigation = useNavigation<any>();

  const progressQuery = useQuery({ queryKey: WEEKLY_PROGRESS_KEY, queryFn: () => sessionService.getWeeklyProgress(12) });
  const goalsQuery = useQuery({ queryKey: SESSION_GOALS_KEY, queryFn: userService.getSessionGoals });

  const progress = progressQuery.data;
  if (!progress) {
    return (
      <LoadingFallback
        skeleton={<SkeletonBlock style={styles.skeleton} />}
        isError={progressQuery.isError}
        onRetry={() => progressQuery.refetch()}
      />
    );
  }

  const weeks = progress.weeks;
  const current = weeks[weeks.length - 1];
  const weeklyGoal = goalsQuery.data?.sessionsPerWeek ?? null;
  // GYM-204: no session in the 12 weeks: say so, with the way to start one.
  const noSession = weeks.every((week) => !week.sessions);

  return (
    <View style={styles.container}>
      {noSession && (
        <InlineEmptyState
          testID="progress-empty"
          icon="barbell-outline"
          message={t("progress.empty")}
          actionLabel={t("progress.emptyAction")}
          onAction={() => navigation.navigate("Workouts")}
        />
      )}
      {/* GYM-229: a new account sees the invitation and its goal, not cards full of 0. */}
      {!noSession && <ThisWeekCard weeks={weeks} />}

      <GoalCard
        sessions={current.sessions}
        goal={weeklyGoal}
        loading={goalsQuery.isLoading}
        onEdit={() => setGoalsOpen(true)}
      />

      {!noSession && <TrainingLogCard trainingDays={progress.trainingDays} currentWeekStart={current.weekStart} />}

      {!noSession && <TrendsCard weeks={weeks} />}

      <GoalsSheet visible={goalsOpen} initial={goalsQuery.data ?? NO_GOALS} onClose={() => setGoalsOpen(false)} />
    </View>
  );
}

/**
 * « Cette semaine »: sessions, duration and external volume of the current week, with the 12-week
 * chart of the selected figure. Also the Progrès tab of one's own profile (GYM-234).
 */
export function ThisWeekCard({ weeks }: { weeks: WeekProgress[] }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [metric, setMetric] = useState<ProgressMetric>("sessions");
  const current = weeks[weeks.length - 1];

  return (
    <View testID="progress-week" style={[styles.card, { backgroundColor: tokens.surface }]}>
      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{t("progress.thisWeek")}</Text>
      <View style={styles.figures}>
        {METRICS.map(({ metric: key, labelKey }) => {
          const selected = key === metric;
          return (
            <Pressable
              key={key}
              testID={`progress-metric-${key}`}
              onPress={() => setMetric(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              style={[styles.figure, selected && { backgroundColor: tokens.surfaceSecondary }]}>
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t(labelKey)}</Text>
              <Text style={{ color: tokens.textPrimary, ...typography.headline }} numberOfLines={1} adjustsFontSizeToFit>
                {formatMetric(t, key, metricValue(current, key))}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <WeeksChart weeks={weeks} metric={metric} />
    </View>
  );
}

/** A figure of the selected metric; no data reads "Pas de donnée", never 0. */
function formatMetric(t: TFunction, metric: ProgressMetric, value: number | null): string {
  if (value === null) return t("progress.noData");
  if (metric === "sessions") return formatDecimal(value);
  if (metric === "volume") return t("progress.volumeValue", { value: formatDecimal(Math.round(value)) });
  const totalMinutes = Math.round(value / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? t("progress.hoursMinutes", { hours, minutes }) : t("progress.minutes", { count: minutes });
}

/** Also used by the Évolution tab of a friend's profile (GYM-210). */
export function WeeksChart({ weeks, metric }: { weeks: WeekProgress[]; metric: ProgressMetric }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const heights = barHeights(weeks, metric);
  const first = weeks[0];

  return (
    <View>
      <View testID="progress-chart" style={[styles.chart, { borderBottomColor: tokens.separator }]}>
        {heights.map((height, index) => {
          const isCurrent = index === heights.length - 1;
          return (
            <View key={weeks[index].weekStart} style={styles.barSlot}>
              {height === null ? (
                <View testID="progress-bar-empty" style={[styles.barEmpty, { borderColor: tokens.separator }]} />
              ) : (
                <View
                  testID="progress-bar"
                  style={[
                    styles.bar,
                    {
                      height: Math.max(3, height * CHART_HEIGHT),
                      backgroundColor: tokens.chart,
                      opacity: isCurrent ? 1 : 0.55,
                    },
                  ]}
                />
              )}
            </View>
          );
        })}
      </View>
      <View style={styles.chartLegend}>
        <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
          {formatDate(`${first.weekStart}T00:00:00Z`, { day: "numeric", month: "short" })}
        </Text>
        <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("progress.thisWeekShort")}</Text>
      </View>
    </View>
  );
}

function GoalCard({
  sessions,
  goal,
  loading,
  onEdit,
}: {
  sessions: number | null;
  goal: number | null;
  loading: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const ratio = goalRatio(sessions, goal);
  const reducedMotion = useReducedMotion();
  // GYM-229: the ring fills up instead of appearing full, and a reached goal gets a success tap.
  const fill = useRef(new Animated.Value(0)).current;
  const target = ratio ?? 0;
  const wasReached = useRef<boolean | null>(null);
  useEffect(() => {
    if (reducedMotion) {
      fill.setValue(target);
      return;
    }
    Animated.timing(fill, { toValue: target, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [target, reducedMotion, fill]);
  const isReached = goal !== null && (sessions ?? 0) >= goal;
  useEffect(() => {
    if (wasReached.current === false && isReached) successNotification();
    wasReached.current = isReached;
  }, [isReached]);

  if (loading) return <SkeletonBlock style={styles.goalSkeleton} />;

  if (goal === null) {
    return (
      <View testID="progress-goal-empty" style={[styles.card, styles.goalRow, { backgroundColor: tokens.surface }]}>
        <View style={[styles.goalIcon, { backgroundColor: tokens.surfaceSecondary }]}>
          <Ionicons name="flag-outline" size={22} color={tokens.textPrimary} />
        </View>
        <View style={styles.goalText}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{t("progress.goalTitle")}</Text>
          <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("progress.goalEmpty")}</Text>
          <Button testID="progress-goal-set" compact label={t("progress.goalSet")} onPress={onEdit} style={styles.goalButton} />
        </View>
      </View>
    );
  }

  const circumference = Math.PI * (RING_SIZE - RING_STROKE);
  const done = sessions ?? 0;
  const reached = done >= goal;
  const ringOffset = fill.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] });
  return (
    <View testID="progress-goal" style={[styles.card, styles.goalRow, { backgroundColor: tokens.surface }]}>
      <View
        accessible
        accessibilityLabel={t("progress.goalRingLabel", { done, goal })}
        style={{ width: RING_SIZE, height: RING_SIZE, alignItems: "center", justifyContent: "center" }}>
        <Svg width={RING_SIZE} height={RING_SIZE} style={StyleSheet.absoluteFill}>
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={(RING_SIZE - RING_STROKE) / 2}
            stroke={tokens.surfaceSecondary}
            strokeWidth={RING_STROKE}
            fill="none"
          />
          <AnimatedCircle
            testID="progress-goal-ring"
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={(RING_SIZE - RING_STROKE) / 2}
            stroke={reached ? tokens.positive : tokens.chart}
            strokeWidth={RING_STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={ringOffset}
            transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
          />
        </Svg>
        <Text testID="progress-goal-count" style={{ color: tokens.textPrimary, ...typography.headline }}>
          {t("progress.goalCount", { done, goal })}
        </Text>
      </View>
      <View style={styles.goalText}>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{t("progress.goalTitle")}</Text>
        <Text style={{ color: tokens.textSecondary, ...typography.callout }}>
          {reached ? t("progress.goalReached") : t("progress.goalLeft", { count: goal - done })}
        </Text>
        {/* GYM-229: a real secondary button instead of a bold text. */}
        <Button testID="progress-goal-edit" compact variant="secondary" label={t("progress.goalEdit")} onPress={onEdit} style={styles.goalButton} />
      </View>
    </View>
  );
}

function TrainingLogCard({ trainingDays, currentWeekStart }: { trainingDays: string[]; currentWeekStart: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  // The current week as the server counted it (UTC), whatever the phone's day.
  const log = trainingLog(trainingDays, mondayOf(currentWeekStart));
  const dayLabels = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(`${currentWeekStart}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() + index);
    return formatDate(day, { weekday: "narrow" });
  });

  const row = (labelKey: string, days: boolean[], testID: string) => (
    <View style={styles.logRow}>
      <Text style={[styles.logLabel, { color: tokens.textSecondary }]} numberOfLines={1}>
        {t(labelKey)}
      </Text>
      {days.map((trained, index) => (
        <View key={index} style={styles.logDay}>
          <View
            testID={`${testID}-${index}`}
            accessibilityLabel={trained ? t("progress.dayTrained") : t("progress.dayRest")}
            style={[
              styles.dot,
              trained ? { backgroundColor: tokens.chart } : { borderWidth: 1.5, borderColor: tokens.separator },
            ]}
          />
        </View>
      ))}
    </View>
  );

  return (
    <View testID="progress-log" style={[styles.card, { backgroundColor: tokens.surface }]}>
      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{t("progress.logTitle")}</Text>
      <View style={styles.logRow}>
        <View style={styles.logLabel} />
        {dayLabels.map((label, index) => (
          <Text key={index} style={[styles.logDay, { color: tokens.textSecondary, ...typography.caption, textAlign: "center" }]}>
            {label}
          </Text>
        ))}
      </View>
      {row("progress.logPrevious", log.previous, "progress-log-previous")}
      {row("progress.logCurrent", log.current, "progress-log-current")}
    </View>
  );
}

function TrendsCard({ weeks }: { weeks: WeekProgress[] }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const trends = METRICS.map(({ metric, labelKey }) => ({ metric, labelKey, direction: trend(weeks, metric) }));
  const any = trends.some((item) => item.direction !== null);

  return (
    <View testID="progress-trends" style={[styles.card, { backgroundColor: tokens.surface }]}>
      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{t("progress.trendsTitle")}</Text>
      {!any && <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("progress.trendsEmpty")}</Text>}
      {any &&
        trends.map(({ metric, labelKey, direction }) => (
          <View key={metric} testID={`progress-trend-${metric}`} style={styles.trendRow}>
            <Text style={{ flex: 1, color: tokens.textPrimary, ...typography.body }}>{t(labelKey)}</Text>
            {direction === null ? (
              <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("progress.trendStable")}</Text>
            ) : (
              <View style={styles.trendValue}>
                <Ionicons
                  name={direction === "up" ? "arrow-up" : "arrow-down"}
                  size={16}
                  color={direction === "up" ? tokens.positive : tokens.error}
                />
                <Text style={{ color: direction === "up" ? tokens.positive : tokens.error, ...typography.callout, fontWeight: "600" }}>
                  {t(direction === "up" ? "progress.trendUp" : "progress.trendDown")}
                </Text>
              </View>
            )}
          </View>
        ))}
      <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("progress.trendsNote")}</Text>
    </View>
  );
}

/** GYM-212 goals, editable from Progrès. */
function GoalsSheet({ visible, initial, onClose }: { visible: boolean; initial: SessionGoals; onClose: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [goals, setGoals] = useState<SessionGoals>(initial);

  useEffect(() => {
    if (visible) setGoals(initial);
  }, [visible, initial]);

  const saveMutation = useMutation({
    mutationFn: userService.updateSessionGoals,
    onSuccess: (saved) => {
      queryClient.setQueryData(SESSION_GOALS_KEY, saved);
      onClose();
    },
    onError: () => showAlert(t("common.error")),
  });

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView
        style={{ backgroundColor: tokens.groupedBackground }}
        contentContainerStyle={[styles.sheet, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.sheetHeader}>
          <Text style={{ color: tokens.textPrimary, ...typography.title, flex: 1 }}>{t("progress.goalsSheetTitle")}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("common.cancel")}>
            <Ionicons name="close" size={24} color={tokens.textSecondary} />
          </Pressable>
        </View>
        <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("progress.goalsSheetHint")}</Text>
        <SessionGoalsEditor goals={goals} onChange={setGoals} />
        <Button
          testID="progress-goals-save"
          label={t("common.save")}
          loading={saveMutation.isPending}
          onPress={() => saveMutation.mutate(goals)}
        />
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  skeleton: { height: 220, borderRadius: radius.lg },
  goalSkeleton: { height: 120, borderRadius: radius.lg },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { ...typography.headline },
  figures: { flexDirection: "row", gap: spacing.xs },
  figure: { flex: 1, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, gap: 2, minHeight: 44 },
  chart: { height: CHART_HEIGHT, flexDirection: "row", alignItems: "flex-end", gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  barSlot: { flex: 1, height: "100%", justifyContent: "flex-end" },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barEmpty: { height: 3, borderTopWidth: 1, borderStyle: "dashed" },
  chartLegend: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.xs },
  goalRow: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  goalIcon: { width: 48, height: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  goalText: { flex: 1, gap: spacing.xs },
  goalButton: { alignSelf: "flex-start", marginTop: spacing.xs },
  logRow: { flexDirection: "row", alignItems: "center" },
  logLabel: { width: 96, ...typography.caption },
  logDay: { flex: 1, alignItems: "center" },
  dot: { width: 14, height: 14, borderRadius: 7 },
  trendRow: { flexDirection: "row", alignItems: "center", minHeight: 32 },
  trendValue: { flexDirection: "row", alignItems: "center", gap: 4 },
  sheet: { padding: spacing.lg, gap: spacing.lg },
  sheetHeader: { flexDirection: "row", alignItems: "center", paddingTop: spacing.sm },
});
