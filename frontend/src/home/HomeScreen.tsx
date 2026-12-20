import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { formatDate, formatDecimal } from "@/utils/format";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { ThemeTokens, mix, radius, spacing, typography } from "@/theme/tokens";
import { Card } from "@/components/Card";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { TypewriterText } from "@/components/TypewriterText";
import { PROFILE_HEADER_BUTTON_CLEARANCE, ProfileHeaderButton, useHeaderScrollVisibility } from "@/components/ProfileHeaderButton";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { userService } from "@/services/userService";
import { sessionService } from "@/services/sessionService";
import { statisticsService } from "@/services/statisticsService";
import { performanceService } from "@/services/performanceService";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import { VaultScreen } from "./VaultScreen";
import { GettingStartedCard } from "./GettingStartedCard";
import { exerciseDisplayName, muscleDisplayName } from "@/i18n/catalogNames";

const ACTIVITY_WEEKS = 7;
const MAX_SESSIONS_PER_WEEK_BAR = 4;

/** GYM-181: activity bar color by height, from the muted accent (first session) up to the full accent. */
function activityShade(barIndex: number, tokens: ThemeTokens): string {
  return mix(tokens.accentMuted, tokens.accent, barIndex / Math.max(1, MAX_SESSIONS_PER_WEEK_BAR - 1));
}
const TOP_RECORDS_LIMIT = 3;
const TOP_MUSCLES_LIMIT = 3;

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function mondayOf(date: Date): Date {
  const result = new Date(date);
  const dayIndex = (result.getDay() + 6) % 7; // Monday = 0 ... Sunday = 6
  result.setDate(result.getDate() - dayIndex);
  result.setHours(0, 0, 0, 0);
  return result;
}

export function HomeScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [showVault, setShowVault] = useState(false);

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const muscleStatsQuery = useQuery({ queryKey: ["muscle-statistics"], queryFn: () => statisticsService.getMuscleStatistics() });
  const topRecordsQuery = useQuery({
    queryKey: ["top-records", TOP_RECORDS_LIMIT],
    queryFn: () => performanceService.getTopRecords(TOP_RECORDS_LIMIT),
  });
  // Real current + longest-ever streak, computed server-side from the full session history â€”
  // replaces the old client-side estimate that only looked at a rolling 3-month window and had
  // no way to know the user's all-time best.
  const streakQuery = useQuery({ queryKey: ["streak"], queryFn: sessionService.getStreak });
  // GYM-149: no session yet = the data cards show what they will look like, not "nothing here".
  const sessionsCountQuery = useQuery({
    queryKey: ["profile", "lifetimeSessionsCount"],
    queryFn: sessionService.getLifetimeSessionsCount,
  });
  const firstTime = sessionsCountQuery.data === 0;

  const now = new Date();
  // Three calendar months comfortably cover the trailing 7-week activity window regardless of
  // where in the current month "today" falls.
  const activityQuery = useQuery({
    queryKey: ["home-activity-window", now.getFullYear(), now.getMonth()],
    queryFn: async () => {
      const months = [0, 1, 2].map((offset) => {
        const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
        return { year: d.getFullYear(), month: d.getMonth() + 1 };
      });
      const results = await Promise.all(months.map(({ year, month }) => sessionService.getCalendar(year, month)));
      return results.flat();
    },
  });

  // Every hook must run before the early return below: the Vault swap changes what this
  // component renders, and React requires the same hooks on every render (GYM-132).
  const { onScroll, hideProgress } = useHeaderScrollVisibility();

  if (showVault) {
    return <VaultScreen onBack={() => setShowVault(false)} />;
  }

  const activeDays = new Set((activityQuery.data ?? []).map((isoDate) => isoDate.slice(0, 10)));
  const currentWeekMonday = mondayOf(now);

  const activityWeeks = Array.from({ length: ACTIVITY_WEEKS }, (_, weekIndex) => {
    const weekStart = new Date(currentWeekMonday);
    weekStart.setDate(weekStart.getDate() - (ACTIVITY_WEEKS - 1 - weekIndex) * 7);
    let count = 0;
    for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
      const day = new Date(weekStart);
      day.setDate(day.getDate() + dayOffset);
      if (activeDays.has(toDateKey(day))) count += 1;
    }
    return Math.min(count, MAX_SESSIONS_PER_WEEK_BAR);
  });
  const activeDaysInWindow = activeDays.size;

  const topMuscles = (muscleStatsQuery.data ?? []).slice(0, TOP_MUSCLES_LIMIT);
  // Share of the user's ALL tracked muscle volume, not just of the top 3 shown â€” an honest
  // "how much of my training went here", which is why the visible bars won't always sum to 100%.
  const totalMuscleVolume = (muscleStatsQuery.data ?? []).reduce((sum, m) => sum + m.weightedVolumeKg, 0);
  const topMuscleValue = topMuscles[0]?.weightedVolumeKg ?? 0;

  const topRecords = topRecordsQuery.data ?? [];
  const currentStreak = streakQuery.data?.currentStreakDays ?? 0;
  const longestStreak = streakQuery.data?.longestStreakDays ?? 0;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: insets.top + PROFILE_HEADER_BUTTON_CLEARANCE,
          paddingHorizontal: spacing.lg,
          paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE,
        }}>
        <FadeSlideIn index={0}>
          <Text style={[styles.eyebrow, { color: tokens.textSecondary }]}>
            {formatDate(now, { weekday: "long", day: "numeric", month: "short" })}
          </Text>
          <TypewriterText
            text={`${t("home.greeting")}${profileQuery.data?.displayName ? `, ${profileQuery.data.displayName}` : ""}`}
            style={[styles.greeting, { color: tokens.textPrimary }]}
            cursorColor={tokens.textPrimary}
          />
        </FadeSlideIn>

        <FadeSlideIn index={1}>
          <GettingStartedCard />
        </FadeSlideIn>

        <FadeSlideIn index={1}>
          <Card>
            <View style={styles.streakHeaderRow}>
              <Text style={[styles.eyebrow, { color: tokens.textSecondary }]}>{t("home.streakTitle")}</Text>
              <Ionicons name="flame" size={22} color={tokens.textPrimary} />
            </View>
            <CountUpNumber value={currentStreak} style={{ color: tokens.highlight, ...styles.streakNumber }} />
            <Text style={[styles.streakDaysActiveLabel, { color: tokens.textSecondary }]}>
              {t("home.streakDaysActive", { count: currentStreak })}
            </Text>
            <View style={[styles.streakDivider, { backgroundColor: tokens.separator }]} />
            <View style={styles.streakBestRow}>
              <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("home.streakPersonalBest")}</Text>
              <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "700" }}>
                {t("home.streakDaysCount", { count: longestStreak })}
              </Text>
            </View>
            <Pressable
              onPress={() => navigation.navigate("Workouts")}
              style={({ pressed }) => [styles.logTodayButton, { backgroundColor: tokens.accent }, pressed && styles.pressed]}>
              <Text style={{ color: tokens.onAccent, ...typography.headline }}>{t("home.streakLogToday")}</Text>
            </Pressable>
          </Card>
        </FadeSlideIn>

        {/* GYM-167: activity feed of the accounts followed (lives in the Profile stack). */}
        <FadeSlideIn index={2}>
          <Pressable
            testID="home-feed"
            accessibilityRole="button"
            onPress={() => (navigation as any).navigate("Settings", { screen: "Feed" })}
            style={({ pressed }) => [styles.feedRow, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
            <Ionicons name="newspaper-outline" size={22} color={tokens.textPrimary} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t("social.feedTitle")}</Text>
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("social.feedHomeDescription")}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
          </Pressable>
        </FadeSlideIn>

        <FadeSlideIn index={2}>
          <Card>
            <View style={styles.cardHeaderRow}>
              {/* The title keeps its full width; the period label gives way first on narrow phones. */}
              <Text style={{ color: tokens.textPrimary, ...typography.headline, flexShrink: 0 }} numberOfLines={1}>
                {t("home.muscleFocusTitle")}
              </Text>
              <Text
                style={[styles.eyebrow, { color: tokens.textSecondary, marginBottom: 0, flexShrink: 1, textAlign: "right" }]}
                numberOfLines={1}>
                {t("home.muscleFocusPeriod")}
              </Text>
            </View>
            {firstTime ? (
              <GhostPreview kind="muscles" />
            ) : topMuscles.length === 0 ? (
              <InlineEmptyState icon="barbell-outline" message={t("home.muscleFocusEmpty")} />
            ) : (
              <View style={styles.muscleList}>
                {topMuscles.map((muscle) => {
                  const share = totalMuscleVolume > 0 ? Math.round((muscle.weightedVolumeKg / totalMuscleVolume) * 100) : 0;
                  const barWidth = topMuscleValue > 0 ? (muscle.weightedVolumeKg / topMuscleValue) * 100 : 0;
                  return (
                    <View key={muscle.muscleCode} style={styles.muscleItem}>
                      <View style={styles.muscleRow}>
                        <Text style={[styles.muscleName, { color: tokens.textPrimary }]}>{muscleDisplayName(muscle.muscleCode, muscle.muscleName)}</Text>
                        <Text style={[styles.musclePercent, { color: tokens.textPrimary }]}>{share}%</Text>
                      </View>
                      <View style={[styles.gauge, { backgroundColor: tokens.surfaceSecondary }]}>
                        <View style={[styles.gaugeFill, { backgroundColor: tokens.textPrimary, width: `${barWidth}%` }]} />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </Card>
        </FadeSlideIn>

        <FadeSlideIn index={3}>
          <Card onPress={() => setShowVault(true)}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.vaultTitleRow}>
                <Ionicons name="trophy" size={18} color={tokens.textPrimary} />
                <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t("home.vaultTitle")}</Text>
              </View>
              <View style={styles.vaultTitleRow}>
                <Text style={[styles.vaultSeeAll, { color: tokens.textSecondary }]}>{t("home.vaultSeeAll")}</Text>
                <Ionicons name="chevron-forward" size={14} color={tokens.textSecondary} />
              </View>
            </View>
            {firstTime ? (
              <GhostPreview kind="records" />
            ) : topRecords.length === 0 ? (
              <InlineEmptyState icon="trophy-outline" message={t("home.vaultEmpty")} />
            ) : (
              <View style={styles.recordList}>
                {topRecords.map((record, index) => (
                  <View key={record.exerciseId} style={styles.recordRow}>
                    {/* Neutral rank chips: red and orange are kept for muscle states (PRODUCT.md), and
                        these used the muscle gauge colors. */}
                    <View
                      style={[
                        styles.recordRankBadge,
                        { backgroundColor: index === 0 ? tokens.accent : tokens.accentSubtle },
                      ]}>
                      <Text style={[styles.recordRankText, { color: index === 0 ? tokens.onAccent : tokens.accentStrong }]}>
                        {index + 1}
                      </Text>
                    </View>
                    <View style={styles.recordExercise}>
                      <Text style={[styles.recordName, { color: tokens.textPrimary }]}>{exerciseDisplayName(record.exerciseCode, record.exerciseName)}</Text>
                      <Text style={[styles.recordDate, { color: tokens.textSecondary }]}>
                        {formatDate(record.achievedAt, { day: "numeric", month: "short", year: "numeric" })}
                      </Text>
                    </View>
                    <View style={styles.recordValueColumn}>
                      <CountUpNumber
                        value={record.estimatedOneRepMaxKg}
                        format={(n) => formatDecimal(Math.round(n * 10) / 10)}
                        suffix={` ${t("units.kg")}`}
                        style={[styles.recordValue, { color: tokens.textPrimary }]}
                      />
                      <Text style={[styles.recordDate, { color: tokens.textSecondary }]}>{t("home.vaultMetric")}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </FadeSlideIn>

        <FadeSlideIn index={4}>
          <Card>
            <View style={styles.cardHeaderRow}>
              <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t("home.activityTitle")}</Text>
              <Text style={[styles.activityCount, { color: tokens.textPrimary }]}>
                {t("home.activitySessionsCount", { count: activeDaysInWindow })}
              </Text>
            </View>
            {firstTime ? (
              <GhostPreview kind="activity" />
            ) : activeDaysInWindow === 0 ? (
              <InlineEmptyState
                icon="calendar-outline"
                message={t("home.activityEmpty")}
                actionLabel={t("home.streakLogToday")}
                onAction={() => navigation.navigate("Workouts")}
              />
            ) : (
              <>
                <View style={styles.activityGrid}>
                  {activityWeeks.map((count, weekIndex) => (
                    <View key={weekIndex} style={styles.activityColumn}>
                      {Array.from({ length: MAX_SESSIONS_PER_WEEK_BAR }, (_, barIndex) => (
                        <View
                          key={barIndex}
                          style={[
                            styles.activityBar,
                            // GYM-181: the higher the bar, the deeper the shade; empty cells are accent-tinted.
                            { backgroundColor: barIndex < count ? activityShade(barIndex, tokens) : tokens.accentSubtle },
                          ]}
                        />
                      ))}
                    </View>
                  ))}
                </View>
                {/* GYM-140: say what a column is (one week) and how to read the fill. */}
                <View style={styles.activityLegend}>
                  <Text style={[styles.legendText, { color: tokens.textSecondary }]}>{t("home.activityLegendWeeks")}</Text>
                  <View style={styles.legendScale}>
                    <Text style={[styles.legendText, { color: tokens.textSecondary }]}>{t("home.activityLegendLess")}</Text>
                    {[tokens.accentSubtle, tokens.accentMuted, mix(tokens.accentMuted, tokens.accent, 0.5), tokens.accent].map((color, level) => (
                      <View key={level} style={[styles.legendSwatch, { backgroundColor: color }]} />
                    ))}
                    <Text style={[styles.legendText, { color: tokens.textSecondary }]}>{t("home.activityLegendMore")}</Text>
                  </View>
                </View>
              </>
            )}
          </Card>
        </FadeSlideIn>
      </ScrollView>

      {/* Rendered last so it paints above the scroll content instead of relying only on zIndex,
          which some RN/platform combinations don't honor against later siblings. */}
      <ProfileHeaderButton hideProgress={hideProgress} />
    </View>
  );
}

/**
 * GYM-149 "aperçu fantôme": before the first session, a data card shows its own shape in gray
 * with one line saying what will fill it, instead of an icon and "nothing here".
 */
function GhostPreview({ kind }: { kind: "muscles" | "records" | "activity" }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const ghost = tokens.surfaceSecondary;

  return (
    <View style={styles.ghost} accessible accessibilityLabel={t("home.ghostCaption")}>
      {kind === "muscles" &&
        [80, 55, 30].map((width) => (
          <View key={width} style={styles.muscleItem}>
            <View style={[styles.ghostLine, { backgroundColor: ghost, width: `${width / 2 + 15}%` }]} />
            <View style={[styles.gauge, { backgroundColor: ghost }]}>
              <View style={[styles.gaugeFill, { backgroundColor: tokens.separator, width: `${width}%` }]} />
            </View>
          </View>
        ))}
      {kind === "records" &&
        [0, 1, 2].map((index) => (
          <View key={index} style={styles.recordRow}>
            <View style={[styles.recordRankBadge, { backgroundColor: ghost }]} />
            <View style={styles.recordExercise}>
              <View style={[styles.ghostLine, { backgroundColor: ghost, width: `${70 - index * 15}%` }]} />
            </View>
            <View style={[styles.ghostLine, { backgroundColor: ghost, width: 48 }]} />
          </View>
        ))}
      {kind === "activity" && (
        <View style={styles.activityGrid}>
          {Array.from({ length: ACTIVITY_WEEKS }, (_, weekIndex) => (
            <View key={weekIndex} style={styles.activityColumn}>
              {Array.from({ length: MAX_SESSIONS_PER_WEEK_BAR }, (_, barIndex) => (
                <View key={barIndex} style={[styles.activityBar, { backgroundColor: ghost }]} />
              ))}
            </View>
          ))}
        </View>
      )}
      <Text style={[styles.legendText, styles.ghostCaption, { color: tokens.textSecondary }]}>{t("home.ghostCaption")}</Text>
    </View>
  );
}

// GYM-135 type scale: nothing under 12 pt, labels in sentence case (no tracked ALL CAPS).
const styles = StyleSheet.create({
  feedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  ghost: { width: "100%", gap: spacing.sm, marginTop: spacing.sm },
  ghostLine: { height: 10, borderRadius: radius.pill },
  ghostCaption: { textAlign: "center", marginTop: spacing.xs },
  eyebrow: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 2,
  },
  greeting: { ...typography.largeTitle, marginBottom: spacing.lg },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    gap: spacing.sm,
  },
  streakHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", width: "100%" },
  streakNumber: { fontSize: 40, fontWeight: "700", lineHeight: 46, marginTop: 4 },
  streakDaysActiveLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  streakDivider: { height: 1, width: "100%", marginVertical: spacing.md },
  streakBestRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", width: "100%" },
  logTodayButton: {
    width: "100%",
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.7 },
  muscleList: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    width: "100%",
  },
  muscleItem: {
    gap: 6,
    width: "100%",
  },
  muscleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
  },
  muscleName: {
    fontSize: 13,
    fontWeight: "600",
  },
  musclePercent: {
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  gauge: {
    height: 4,
    borderRadius: radius.pill,
    width: "100%",
    overflow: "hidden",
  },
  gaugeFill: {
    height: 4,
    borderRadius: radius.pill,
  },
  vaultTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  vaultSeeAll: {
    fontSize: 13,
    fontWeight: "600",
  },
  recordList: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    width: "100%",
  },
  recordRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    width: "100%",
  },
  recordRankBadge: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  recordRankText: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  recordExercise: {
    flex: 1,
    gap: 2,
  },
  recordName: {
    fontSize: 15,
    fontWeight: "600",
  },
  recordDate: {
    fontSize: 12,
  },
  recordValueColumn: { alignItems: "flex-end", gap: 2 },
  recordValue: {
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  activityCount: {
    fontSize: 13,
    fontWeight: "600",
  },
  activityGrid: {
    flexDirection: "row",
    gap: 5,
    width: "100%",
    marginTop: spacing.sm,
  },
  activityColumn: {
    flex: 1,
    gap: 5,
  },
  activityBar: {
    height: 13,
    borderRadius: radius.md,
    width: "100%",
  },
  activityLegend: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    marginTop: spacing.sm,
  },
  legendScale: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendSwatch: { width: 10, height: 10, borderRadius: radius.md },
  legendText: { fontSize: 12 },
});
