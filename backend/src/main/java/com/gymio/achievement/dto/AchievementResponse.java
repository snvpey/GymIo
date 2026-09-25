package com.gymio.achievement.dto;

import com.gymio.common.enums.AchievementCategory;

public record AchievementResponse(
        String code, AchievementCategory category, int tier, long threshold, long currentValue, boolean unlocked) {}
