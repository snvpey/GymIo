import { apiClient } from "./apiClient";

export type AchievementCategory =
  | "WORKOUT_COUNT"
  | "STREAK_WEEKS"
  | "EXERCISE_VARIETY"
  | "BODY_TRACKING"
  | "STRENGTH_VOLUME"
  // GYM-243: the starter challenge, one achievement per step of the « Défi de démarrage ».
  | "STARTER";

export interface Achievement {
  code: string;
  category: AchievementCategory;
  tier: number;
  threshold: number;
  currentValue: number;
  unlocked: boolean;
}

export interface AchievementSummary {
  totalUnlocked: number;
  totalCount: number;
  unlockedCountByTier: Record<string, number>;
  highestUnlockedPerCategory: Achievement[];
}

/** i18n key per category — never render `achievement.category` (a raw backend enum) directly in the UI. */
export const ACHIEVEMENT_CATEGORY_LABEL_KEYS: Record<AchievementCategory, string> = {
  WORKOUT_COUNT: "achievements.categoryWorkoutCount",
  STREAK_WEEKS: "achievements.categoryStreakWeeks",
  EXERCISE_VARIETY: "achievements.categoryExerciseVariety",
  BODY_TRACKING: "achievements.categoryBodyTracking",
  STRENGTH_VOLUME: "achievements.categoryStrengthVolume",
  STARTER: "achievements.categoryStarter",
};

/** i18n key of the unit counted by each category ("séances", "kg"...), shown next to every threshold. */
export const ACHIEVEMENT_UNIT_KEYS: Record<AchievementCategory, string> = {
  WORKOUT_COUNT: "performance.achievementUnitWorkoutCount",
  STREAK_WEEKS: "performance.achievementUnitStreakWeeks",
  EXERCISE_VARIETY: "performance.achievementUnitExerciseVariety",
  BODY_TRACKING: "performance.achievementUnitBodyTracking",
  STRENGTH_VOLUME: "performance.achievementUnitStrengthVolume",
  STARTER: "performance.achievementUnitStarter",
};

// Real, fixed per-category colors (Figma calls for colored medals here, unlike the app's usual
// monochrome accent) — one hue per achievement category so they're distinguishable at a glance.
export const ACHIEVEMENT_CATEGORY_COLORS: Record<AchievementCategory, string> = {
  WORKOUT_COUNT: "#4A9EFF",
  STREAK_WEEKS: "#FF9500",
  EXERCISE_VARIETY: "#AF52DE",
  BODY_TRACKING: "#34C759",
  STRENGTH_VOLUME: "#FF3B30",
  STARTER: "#FFCC00",
};

/** GYM-243: each starter achievement is one step, named by its own i18n key (no threshold to show). */
export const STARTER_ACHIEVEMENT_LABEL_KEYS: Record<string, string> = {
  STARTER_FIRST_SESSION: "achievements.starterFirstSession",
  STARTER_FOLLOW_3: "achievements.starterFollow3",
  STARTER_PROFILE_PHOTO: "achievements.starterProfilePhoto",
  STARTER_WEEKLY_GOAL: "achievements.starterWeeklyGoal",
  STARTER_FIRST_POST: "achievements.starterFirstPost",
};

export const achievementService = {
  getAll: () => apiClient.get<Achievement[]>("/achievements"),
  getSummary: () => apiClient.get<AchievementSummary>("/achievements/summary"),
};
