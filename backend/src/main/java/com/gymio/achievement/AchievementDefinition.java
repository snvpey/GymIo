package com.gymio.achievement;

import com.gymio.common.enums.AchievementCategory;

/** One catalog entry. {@code tier} is 1-5 (bronze..diamond), shared across every category. */
public record AchievementDefinition(String code, AchievementCategory category, int tier, long threshold) {}
