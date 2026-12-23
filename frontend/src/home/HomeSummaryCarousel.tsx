import React, { useState } from "react";
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { ON_MEDIA, rowIconColor } from "@/theme/fixedColors";
import { Button } from "@/components/Button";
import { SkeletonBlock } from "@/components/Skeleton";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import { sessionService } from "@/services/sessionService";
import { userService } from "@/services/userService";
import { formatDecimal } from "@/utils/format";
import { SESSION_GOALS_KEY, WEEKLY_PROGRESS_KEY } from "@/performance/progress/ProgressView";
import { goalProgress, weekSummary } from "./homeCarousel";

const CARD_GAP = spacing.md;

/** Duration of the week: "1 h 20 min" or "45 min". */
function formatDuration(t: TFunction, seconds: number): string {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? t("progress.hoursMinutes", { hours, minutes }) : t("progress.minutes", { count: minutes });
}

/**
 * Top of the home screen (GYM-226), inspired by Strava's home: three cards swiped sideways with
 * page dots. Résumé de la semaine (sessions, duration, external volume and the change from last
 * week), Objectif de la semaine, Série. A new account never sees a 0: each card then invites to
 * act with a button. The figures of the week come from the same query as Performance > Progrès.
 */
export function HomeSummaryCarousel({ currentStreak, longestStreak }: { currentStreak: number; longestStreak: number }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const cardWidth = width - spacing.lg * 2;

  const progressQuery = useQuery({ queryKey: WEEKLY_PROGRESS_KEY, queryFn: () => sessionService.getWeeklyProgress(12) });
  const goalsQuery = useQuery({ queryKey: SESSION_GOALS_KEY, queryFn: userService.getSessionGoals });

  const weeks = progressQuery.data?.weeks;
  const summary = weekSummary(weeks);
  const sessionsThisWeek = summary?.sessions ?? 0;
  const weeklyGoal = goalsQuery.data?.sessionsPerWeek ?? null;
  const startSession = () => navigation.navigate("Workouts");
  const openProgress = () => navigation.navigate("Performance");

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / (cardWidth + CARD_GAP));
    setPage(Math.max(0, Math.min(2, next)));
  };

  const cards = [
    // Résumé de la semaine
    <CarouselCard
      key="summary"
      testID="home-card-summary"
      width={cardWidth}
      icon="stats-chart"
      iconColor={rowIconColor(0)}
      title={t("homeCarousel.summaryTitle")}>
      {progressQuery.isLoading ? (
        <SkeletonBlock style={styles.skeleton} />
      ) : summary ? (
        <>
          <View style={styles.figures}>
            <Figure testID="home-summary-sessions" label={t("progress.metricSessions")}>
              <View style={styles.figureValue}>
                <CountUpNumber value={summary.sessions} style={{ color: tokens.textPrimary, ...typography.title }} />
                {summary.sessionsChange !== null && summary.sessionsChange !== 0 && (
                  <View
                    testID="home-summary-change"
                    accessible
                    accessibilityLabel={t(summary.sessionsChange > 0 ? "homeCarousel.changeUp" : "homeCarousel.changeDown", {
                      count: Math.abs(summary.sessionsChange),
                    })}
                    style={styles.change}>
                    <Ionicons
                      name={summary.sessionsChange > 0 ? "arrow-up" : "arrow-down"}
                      size={13}
                      color={summary.sessionsChange > 0 ? tokens.positive : tokens.textSecondary}
                    />
                    <Text
                      style={{
                        color: summary.sessionsChange > 0 ? tokens.positive : tokens.textSecondary,
                        ...typography.caption,
                        fontWeight: "600",
                      }}>
                      {Math.abs(summary.sessionsChange)}
                    </Text>
                  </View>
                )}
              </View>
            </Figure>
            {summary.durationSeconds !== null && (
              <Figure testID="home-summary-duration" label={t("progress.metricDuration")}>
                <Text style={{ color: tokens.textPrimary, ...typography.title }} numberOfLines={1} adjustsFontSizeToFit>
                  {formatDuration(t, summary.durationSeconds)}
                </Text>
              </Figure>
            )}
            {summary.volumeKg !== null && (
              <Figure testID="home-summary-volume" label={t("progress.metricVolume")}>
                <Text style={{ color: tokens.textPrimary, ...typography.title }} numberOfLines={1} adjustsFontSizeToFit>
                  {t("progress.volumeValue", { value: formatDecimal(Math.round(summary.volumeKg)) })}
                </Text>
              </Figure>
            )}
          </View>
          <Button testID="home-summary-more" compact variant="plain" label={t("homeCarousel.seeMore")} onPress={openProgress} style={styles.link} />
        </>
      ) : (
        <>
          <Text testID="home-summary-invite" style={[styles.body, { color: tokens.textSecondary }]}>
            {t("homeCarousel.summaryEmpty")}
          </Text>
          <Button testID="home-summary-start" compact label={t("homeCarousel.startSession")} onPress={startSession} />
        </>
      )}
    </CarouselCard>,

    // Objectif de la semaine
    <CarouselCard
      key="goal"
      testID="home-card-goal"
      width={cardWidth}
      icon="flag"
      iconColor={rowIconColor(2)}
      title={t("homeCarousel.goalTitle")}>
      {goalsQuery.isLoading || progressQuery.isLoading ? (
        <SkeletonBlock style={styles.skeleton} />
      ) : weeklyGoal ? (
        <>
          <Text testID="home-goal-progress" style={{ color: tokens.textPrimary, ...typography.title }}>
            {t("homeCarousel.goalProgress", { done: sessionsThisWeek, goal: weeklyGoal })}
          </Text>
          <View
            style={[styles.track, { backgroundColor: tokens.surfaceSecondary }]}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: weeklyGoal, now: Math.min(sessionsThisWeek, weeklyGoal) }}>
            <View
              style={[
                styles.fill,
                {
                  width: `${goalProgress(sessionsThisWeek, weeklyGoal) * 100}%`,
                  backgroundColor: sessionsThisWeek >= weeklyGoal ? tokens.positive : tokens.chart,
                },
              ]}
            />
          </View>
          {sessionsThisWeek >= weeklyGoal ? (
            <Text testID="home-goal-reached" style={[styles.body, { color: tokens.positive, fontWeight: "600" }]}>
              {t("homeCarousel.goalReached")}
            </Text>
          ) : (
            <Button testID="home-goal-start" compact label={t("homeCarousel.startSession")} onPress={startSession} />
          )}
          <Button testID="home-goal-edit" compact variant="plain" label={t("homeCarousel.goalEdit")} onPress={openProgress} style={styles.link} />
        </>
      ) : (
        <>
          <Text testID="home-goal-invite" style={[styles.body, { color: tokens.textSecondary }]}>
            {t("homeCarousel.goalEmpty")}
          </Text>
          <Button testID="home-goal-set" compact label={t("homeCarousel.goalSet")} onPress={openProgress} />
        </>
      )}
    </CarouselCard>,

    // Série
    <CarouselCard
      key="streak"
      testID="home-card-streak"
      width={cardWidth}
      icon="flame"
      iconColor={rowIconColor(4)}
      title={t("home.streakTitle")}>
      {currentStreak > 0 ? (
        <>
          <View style={styles.figureValue}>
            <CountUpNumber testID="home-streak-count" value={currentStreak} style={{ color: tokens.textPrimary, ...typography.keyFigure }} />
            <Text style={[styles.body, { color: tokens.textSecondary }]}>{t("home.streakDaysActive", { count: currentStreak })}</Text>
          </View>
        </>
      ) : (
        <Text testID="home-streak-invite" style={[styles.body, { color: tokens.textSecondary }]}>
          {t("homeCarousel.streakEmpty")}
        </Text>
      )}
      {longestStreak > 0 && (
        <View style={styles.bestRow}>
          <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("home.streakPersonalBest")}</Text>
          <Text testID="home-streak-best" style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "700" }}>
            {t("home.streakDaysCount", { count: longestStreak })}
          </Text>
        </View>
      )}
      <Button testID="home-streak-log" compact label={t("home.streakLogToday")} onPress={startSession} />
    </CarouselCard>,
  ];

  return (
    <View testID="home-carousel" style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={cardWidth + CARD_GAP}
        snapToAlignment="start"
        onMomentumScrollEnd={onScrollEnd}
        contentContainerStyle={{ gap: CARD_GAP }}>
        {cards}
      </ScrollView>
      <View style={styles.dots} accessibilityLabel={t("homeCarousel.pageLabel", { page: page + 1, total: cards.length })}>
        {cards.map((card, index) => (
          <View
            key={card.key}
            testID={`home-carousel-dot-${index}`}
            style={[styles.dot, { backgroundColor: index === page ? tokens.textPrimary : tokens.separator }]}
          />
        ))}
      </View>
    </View>
  );
}

function CarouselCard({
  testID,
  width,
  icon,
  iconColor,
  title,
  children,
}: {
  testID: string;
  width: number;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconColor: string;
  title: string;
  children: React.ReactNode;
}) {
  const { tokens } = useTheme();
  return (
    <View testID={testID} style={[styles.card, { width, backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconTile, { backgroundColor: iconColor }]}>
          <Ionicons name={icon} size={16} color={ON_MEDIA} />
        </View>
        <Text style={{ color: tokens.textPrimary, ...typography.headline, flex: 1 }} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

function Figure({ testID, label, children }: { testID: string; label: string; children: React.ReactNode }) {
  const { tokens } = useTheme();
  return (
    <View testID={testID} style={styles.figure}>
      <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.sm, gap: spacing.sm },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, minHeight: 188 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  iconTile: { width: 28, height: 28, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  figures: { flexDirection: "row", gap: spacing.md },
  figure: { flex: 1, gap: 2 },
  figureValue: { flexDirection: "row", alignItems: "baseline", gap: spacing.sm },
  change: { flexDirection: "row", alignItems: "center", gap: 1 },
  body: { ...typography.callout },
  link: { alignSelf: "flex-start", marginTop: -spacing.sm },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
  bestRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  skeleton: { height: 96, borderRadius: radius.md },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
