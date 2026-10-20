package com.gymio.performance;

import com.gymio.common.enums.ExperienceLevel;
import java.math.BigDecimal;

/**
 * Outcome of {@link ExerciseLevelCalculator}. Either {@code level} is set (with the basis and the
 * value it was derived from), or {@code unavailableReason} explains why not.
 */
public record ExerciseLevelResult(
        ExperienceLevel level,
        ExerciseLevelBasis basis,
        BigDecimal value,
        BigDecimal nextLevelThreshold,
        ExerciseLevelUnavailableReason unavailableReason) {

    static ExerciseLevelResult unavailable(ExerciseLevelBasis basis, ExerciseLevelUnavailableReason reason) {
        return new ExerciseLevelResult(null, basis, null, null, reason);
    }
}
