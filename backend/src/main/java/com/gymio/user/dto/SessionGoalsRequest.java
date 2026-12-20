package com.gymio.user.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/**
 * Session goals of the signed-in user (GYM-212). Each goal is optional: null means no goal. The
 * request replaces the three goals at once.
 */
public record SessionGoalsRequest(
        @Min(1) @Max(14) Integer sessionsPerWeek,
        @Min(1) @Max(62) Integer sessionsPerMonth,
        @Min(1) @Max(400) Integer sessionsPerYear) {}
