package com.gymio.achievement.dto;

import java.util.List;
import java.util.Map;

/**
 * {@code highestUnlockedPerCategory} is the most impressive currently-unlocked achievement per
 * category (highest threshold met) — a stand-in for "most recent" since achievements carry no
 * unlock timestamp (nothing is persisted; see {@code AchievementCatalog}).
 */
public record AchievementSummaryResponse(
        long totalUnlocked,
        long totalCount,
        Map<Integer, Long> unlockedCountByTier,
        List<AchievementResponse> highestUnlockedPerCategory) {}
