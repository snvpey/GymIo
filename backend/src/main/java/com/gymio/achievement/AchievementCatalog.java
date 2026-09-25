package com.gymio.achievement;

import com.gymio.common.enums.AchievementCategory;
import java.util.List;
import java.util.Map;

/**
 * The fixed set of ~100 achievements: 20 increasing thresholds per {@link AchievementCategory},
 * grouped into 5 tiers of 4 consecutive thresholds each (tier 1 = the 4 easiest, tier 5 = the 4
 * hardest) — 5 medal tiers reused across every category, not one medal per category.
 */
final class AchievementCatalog {

    private static final int THRESHOLDS_PER_TIER = 4;

    private static final Map<AchievementCategory, long[]> THRESHOLDS = Map.of(
            AchievementCategory.WORKOUT_COUNT,
            new long[] {1, 5, 10, 20, 35, 50, 75, 100, 125, 150, 175, 200, 250, 300, 350, 400, 450, 500, 600, 750},
            AchievementCategory.STREAK_WEEKS,
            new long[] {1, 2, 3, 4, 6, 8, 10, 12, 15, 18, 20, 25, 30, 35, 40, 45, 50, 60, 75, 100},
            AchievementCategory.EXERCISE_VARIETY,
            new long[] {1, 2, 3, 5, 7, 10, 12, 15, 18, 20, 22, 25, 28, 30, 33, 35, 38, 40, 45, 50},
            AchievementCategory.BODY_TRACKING,
            new long[] {1, 2, 3, 5, 7, 10, 12, 15, 18, 20, 22, 25, 28, 30, 33, 35, 38, 40, 45, 50},
            AchievementCategory.STRENGTH_VOLUME,
            new long[] {
                500, 1_000, 2_500, 5_000, 10_000, 20_000, 35_000, 50_000, 75_000, 100_000, 150_000, 200_000, 250_000,
                300_000, 400_000, 500_000, 600_000, 750_000, 1_000_000, 1_500_000
            });

    private static final List<AchievementDefinition> ALL = buildAll();

    private AchievementCatalog() {}

    static List<AchievementDefinition> all() {
        return ALL;
    }

    private static List<AchievementDefinition> buildAll() {
        List<AchievementDefinition> definitions = new java.util.ArrayList<>();
        for (AchievementCategory category : AchievementCategory.values()) {
            long[] thresholds = THRESHOLDS.get(category);
            for (int index = 0; index < thresholds.length; index++) {
                int tier = (index / THRESHOLDS_PER_TIER) + 1;
                String code = category.name() + "_" + thresholds[index];
                definitions.add(new AchievementDefinition(code, category, tier, thresholds[index]));
            }
        }
        return List.copyOf(definitions);
    }
}
