package com.gymio.performance;

import com.gymio.common.enums.ExperienceLevel;
import java.math.BigDecimal;

/**
 * Thresholds turning one measured value into a level: below {@code intermediateThreshold} is
 * BEGINNER, from it up to {@code advancedThreshold} (excluded) is INTERMEDIATE, from {@code
 * advancedThreshold} on is ADVANCED.
 */
public record ExerciseLevelStandard(
        ExerciseLevelBasis basis, BigDecimal intermediateThreshold, BigDecimal advancedThreshold) {

    public ExerciseLevelStandard {
        if (basis == null || intermediateThreshold == null || advancedThreshold == null) {
            throw new IllegalArgumentException("basis and thresholds are required");
        }
        if (intermediateThreshold.compareTo(advancedThreshold) >= 0) {
            throw new IllegalArgumentException("intermediateThreshold must be lower than advancedThreshold");
        }
    }

    public static ExerciseLevelStandard of(ExerciseLevelBasis basis, String intermediate, String advanced) {
        return new ExerciseLevelStandard(basis, new BigDecimal(intermediate), new BigDecimal(advanced));
    }

    public ExperienceLevel levelFor(BigDecimal value) {
        if (value.compareTo(advancedThreshold) >= 0) {
            return ExperienceLevel.ADVANCED;
        }
        if (value.compareTo(intermediateThreshold) >= 0) {
            return ExperienceLevel.INTERMEDIATE;
        }
        return ExperienceLevel.BEGINNER;
    }

    /** Threshold of the level right above {@code level}, or {@code null} when already ADVANCED. */
    public BigDecimal nextThreshold(ExperienceLevel level) {
        return switch (level) {
            case BEGINNER -> intermediateThreshold;
            case INTERMEDIATE -> advancedThreshold;
            case ADVANCED -> null;
        };
    }
}
