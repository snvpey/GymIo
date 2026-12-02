import { BackLink } from "@/components/BackLink";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { RankedListSkeleton } from "@/components/ScreenSkeletons";
import { EmptyState } from "@/components/EmptyState";
import { Card } from "@/components/Card";
import {
  ACHIEVEMENT_CATEGORY_COLORS,
  ACHIEVEMENT_CATEGORY_LABEL_KEYS,
  Achievement,
  AchievementCategory,
  achievementService,
} from "@/services/achievementService";

const CATEGORY_ORDER: AchievementCategory[] = [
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
  const sorted = [...achievements].sort((a, b) => a.threshold - b.threshold);
  const categoryColor = ACHIEVEMENT_CATEGORY_COLORS[category];

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t(ACHIEVEMENT_CATEGORY_LABEL_KEYS[category])}</Text>
      <Card>
        {sorted.map((achievement, index) => (
          <View key={achievement.code}>
            {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
            <View style={styles.row}>
              <View
                style={[
                  styles.medalBadge,
                  { backgroundColor: achievement.unlocked ? `${categoryColor}33` : tokens.surfaceSecondary },
                ]}>
                <Ionicons
                  name={achievement.unlocked ? "medal" : "medal-outline"}
                  size={20}
                  color={achievement.unlocked ? categoryColor : tokens.textTertiary}
                />
              </View>
              <Text style={{ color: achievement.unlocked ? tokens.textPrimary : tokens.textTertiary, flex: 1 }}>
                {t(`achievements.tier${achievement.tier}`)} · {achievement.threshold}
              </Text>
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                {achievement.unlocked ? "✓" : `${achievement.currentValue}/${achievement.threshold}`}
              </Text>
            </View>
          </View>
        ))}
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
    textTransform: "uppercase",
  },
  divider: { height: 1, marginVertical: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs },
  medalBadge: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
