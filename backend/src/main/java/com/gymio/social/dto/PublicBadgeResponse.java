package com.gymio.social.dto;

import com.gymio.common.enums.AchievementCategory;

/** An unlocked achievement shown on a profile (GYM-210). Body tracking badges are never listed. */
public record PublicBadgeResponse(String code, AchievementCategory category, int tier, long threshold) {}
