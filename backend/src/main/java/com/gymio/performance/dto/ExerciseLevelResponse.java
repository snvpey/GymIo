package com.gymio.performance.dto;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.performance.ExerciseLevelBasis;
import com.gymio.performance.ExerciseLevelUnavailableReason;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Level of the current user on one exercise (Besoin.txt section 9). {@code level} is null when it
 * cannot be computed, {@code unavailableReason} then says why (code translated by the client).
 * Always an estimate derived from the best recorded performance.
 */
public record ExerciseLevelResponse(
        UUID exerciseId,
        String exerciseCode,
        String exerciseName,
        ExperienceLevel level,
        ExerciseLevelBasis basis,
        BigDecimal value,
        BigDecimal nextLevelThreshold,
        int sessionCount,
        ExerciseLevelUnavailableReason unavailableReason) {}
