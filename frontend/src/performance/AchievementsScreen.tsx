import { BackLink } from "@/components/BackLink";
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { RankedListSkeleton } from "@/components/ScreenSkeletons";
import { EmptyState } from "@/components/EmptyState";
import { Card } from "@/components/Card";
import {
  ACHIEVEMENT_CATEGORY_COLORS,
  ACHIEVEMENT_CATEGORY_LABEL_KEYS,
  ACHIEVEMENT_UNIT_KEYS,
  STARTER_ACHIEVEMENT_LABEL_KEYS,
  Achievement,
  AchievementCategory,
  achievementService,
} from "@/services/achievementService";
import { formatDecimal } from "@/utils/format";
import { AchievementIcon } from "@/components/AchievementIcon";

const CATEGORY_ORDER: AchievementCategory[] = [
  // GYM-243: the starter challenge first, the first achievements a new account earns.
  "STARTER",
  "WORKOUT_COUNT",
  "STREAK_WEEKS",
  "EXERCISE_VARIETY",
  "BODY_TRACKING",
  "STRENGTH_VOLUME",
];

export function AchievementsScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const achievementsQuery = useQuery({ queryKey: ["achievements"], queryFn: achievementService.getAll });

  if (achievementsQuery.isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.groupedBackground, paddingTop: insets.top + spacing.md }]}>
        <RankedListSkeleton />
      </View>
    );
  }
  if (achievementsQuery.isError || !achievementsQuery.data) {
    return <EmptyState icon="alert-circle-outline" message={t("common.error")} />;
  }

  const unlockedCount = achievementsQuery.data.filter((a) => a.unlocked).length;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.groupedBackground }]}
      contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingBottom: spacing.xl }}>
      <BackLink label={t("workouts.back")} onPress={onBack} />

      <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("achievements.title")}</Text>
      <Text style={{ color: tokens.textSecondary, marginBottom: spacing.md }}>
        {unlockedCount} / {achievementsQuery.data.length} {t("achievements.unlockedOf")}
      </Text>

      {CATEGORY_ORDER.map((category) => (
        <CategorySection
          key={category}
          category={category}
          achievements={achievementsQuery.data!.filter((a) => a.category === category)}
        />
      ))}
    </ScrollView>
  );
}

function CategorySection({ category, achievements }: { category: AchievementCategory; achievements: Achievement[] }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [showAllTiers, setShowAllTiers] = useState(false);
  // GYM-243: the starter steps keep the order of the card (the back sends them in that order).
  const isStarter = category === "STARTER";
  const sorted = isStarter ? achievements : [...achievements].sort((a, b) => a.threshold - b.threshold);
  const categoryColor = ACHIEVEMENT_CATEGORY_COLORS[category];
  const unit = t(ACHIEVEMENT_UNIT_KEYS[category]);

  // Folded by default to the last tier earned and the one goal in progress; the other tiers open on demand.
  const nextGoal = sorted.find((a) => !a.unlocked);
  const lastUnlocked = [...sorted].reverse().find((a) => a.unlocked);
  // GYM-243: the 5 starter steps are not tiers of one goal: all of them stay visible.
  const summary = isStarter ? sorted : sorted.filter((a) => a === lastUnlocked || a === nextGoal);
  const visible = showAllTiers ? sorted : summary;
  const hiddenCount = sorted.length - summary.length;
  if (sorted.length === 0) return null;

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t(ACHIEVEMENT_CATEGORY_LABEL_KEYS[category])}</Text>
      <Card>
        {visible.map((achievement, index) => {
          const isNextGoal = isStarter ? !achievement.unlocked : achievement === nextGoal;
          const starterLabelKey = isStarter ? STARTER_ACHIEVEMENT_LABEL_KEYS[achievement.code] : undefined;
          const progress = Math.min(1, achievement.currentValue / achievement.threshold);
          return (
            <View key={achievement.code}>
              {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
              <View style={styles.row}>
                {/* GYM-180: the category's own badge, switched off until the tier is unlocked. */}
                <AchievementIcon category={achievement.category} tier={achievement.tier} unlocked={achievement.unlocked} size={36} />
                <View style={styles.rowBody}>
                  <View style={styles.rowLine}>
                    <Text
                      style={{
                        color: achievement.unlocked || isNextGoal ? tokens.textPrimary : tokens.textSecondary,
                        flex: 1,
                      }}>
                      {starterLabelKey
                        ? t(starterLabelKey)
                        : `${formatDecimal(achievement.threshold)} ${unit} · ${t(`achievements.tier${achievement.tier}`)}`}
                    </Text>
                    {achievement.unlocked ? (
                      <Ionicons name="checkmark" size={18} color={categoryColor} />
                    ) : isNextGoal ? (
                      <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                        {formatDecimal(achievement.currentValue)}/{formatDecimal(achievement.threshold)}
                      </Text>
                    ) : null}
                  </View>
                  {isNextGoal && (
                    <View style={[styles.progressTrack, { backgroundColor: tokens.surfaceSecondary }]}>
                      <View
                        style={[styles.progressFill, { backgroundColor: categoryColor, width: `${progress * 100}%` }]}
                      />
                    </View>
                  )}
                </View>
              </View>
            </View>
          );
        })}
        {hiddenCount > 0 && (
          <>
            <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
            <Pressable
              onPress={() => setShowAllTiers((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showAllTiers }}
              style={({ pressed }) => [styles.toggle, pressed && { opacity: 0.6 }]}>
              <Text style={{ color: tokens.accent, flex: 1 }}>
                {showAllTiers ? t("achievements.showLessTiers") : t("achievements.showMoreTiers", { count: hiddenCount })}
              </Text>
              <Ionicons name={showAllTiers ? "chevron-up" : "chevron-down"} size={18} color={tokens.accent} />
            </Pressable>
          </>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.lg },
  title: { ...typography.title },
  section: { marginTop: spacing.md },
  sectionLabel: {
    fontSize: typography.caption.fontSize,
    marginBottom: spacing.sm,
  },
  divider: { height: 1, marginVertical: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs },
  rowBody: { flex: 1, gap: spacing.xs },
  rowLine: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  progressTrack: { height: 6, borderRadius: radius.pill, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: radius.md },
  toggle: { flexDirection: "row", alignItems: "center", minHeight: 44 },
});
