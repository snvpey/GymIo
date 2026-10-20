package com.gymio.performance;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.session.Set;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collection;
import java.util.Comparator;
import java.util.Objects;
import org.springframework.stereotype.Component;

/**
 * Computes the level of a user on one exercise from the sets they recorded (Besoin.txt section
 * 9: "Bench Press INTERMEDIATE, Pull Up ADVANCED"). Pure computation, nothing is stored: the
 * value is derived from data that already exists, so it never needs its own table.
 *
 * <p>Based on the best performance ever recorded, so a level never drops after an easier
 * session. The global calculated level (User.calculatedLevel) is meant to be built on top of
 * these per-exercise levels, never the other way round, and the declared level is never touched.
 */
@Component
public class ExerciseLevelCalculator {

    private final OneRepMaxEstimator oneRepMaxEstimator;

    public ExerciseLevelCalculator(OneRepMaxEstimator oneRepMaxEstimator) {
        this.oneRepMaxEstimator = oneRepMaxEstimator;
    }

    /**
     * @param exerciseCode code of the exercise, picks its specific standard when there is one
     * @param sets every set recorded by the user on this exercise (already filtered)
     * @param bodyWeightKg latest known body weight, {@code null} when never measured
     */
    public ExerciseLevelResult calculate(String exerciseCode, Collection<Set> sets, BigDecimal bodyWeightKg) {
        if (sets == null || sets.isEmpty()) {
            return ExerciseLevelResult.unavailable(null, ExerciseLevelUnavailableReason.NO_DATA);
        }

        ExerciseLevelStandard specific = ExerciseLevelStandards.forCode(exerciseCode);
        if (specific != null) {
            ExerciseLevelResult result = evaluate(specific, sets, bodyWeightKg);
            if (result != null) {
                return result;
            }
        }
        for (ExerciseLevelStandard fallback : ExerciseLevelStandards.defaults()) {
            ExerciseLevelResult result = evaluate(fallback, sets, bodyWeightKg);
            if (result != null) {
                return result;
            }
        }
        return ExerciseLevelResult.unavailable(null, ExerciseLevelUnavailableReason.NO_DATA);
    }

    /** {@code null} when the sets hold no data for this standard's basis. */
    private ExerciseLevelResult evaluate(ExerciseLevelStandard standard, Collection<Set> sets, BigDecimal bodyWeightKg) {
        BigDecimal value = null;
        switch (standard.basis()) {
            case RELATIVE_STRENGTH -> {
                BigDecimal bestOneRepMax = bestExternalOneRepMax(sets);
                if (bestOneRepMax == null) {
                    return null;
                }
                if (bodyWeightKg == null || bodyWeightKg.signum() <= 0) {
                    return ExerciseLevelResult.unavailable(
                            ExerciseLevelBasis.RELATIVE_STRENGTH, ExerciseLevelUnavailableReason.BODY_WEIGHT_REQUIRED);
                }
                value = bestOneRepMax.divide(bodyWeightKg, 2, RoundingMode.HALF_UP);
            }
            case MAX_REPETITIONS -> value = positiveMax(sets.stream().map(Set::getRepetitions).filter(Objects::nonNull));
            case MAX_DURATION_SECONDS -> value =
                    positiveMax(sets.stream().map(Set::getDurationSeconds).filter(Objects::nonNull));
            default -> throw new IllegalStateException("Unknown basis " + standard.basis());
        }
        if (value == null) {
            return null;
        }
        ExperienceLevel level = standard.levelFor(value);
        return new ExerciseLevelResult(level, standard.basis(), value, standard.nextThreshold(level), null);
    }

    /**
     * Best Epley 1RM on the external load only. Sets where the body weight was captured
     * (bodyweight movements such as a weighted pull-up) are left out: their external load is only
     * an add-on and would not compare with a barbell lift.
     */
    private BigDecimal bestExternalOneRepMax(Collection<Set> sets) {
        return sets.stream()
                .filter(s -> s.getBodyWeightAtSetKg() == null)
                .filter(s -> s.getRepetitions() != null && s.getExternalLoadKg() != null)
                .map(s -> oneRepMaxEstimator.estimate(s.getExternalLoadKg(), s.getRepetitions()))
                .filter(Objects::nonNull)
                .max(Comparator.naturalOrder())
                .orElse(null);
    }

    private BigDecimal positiveMax(java.util.stream.Stream<Integer> values) {
        return values.filter(v -> v > 0)
                .max(Comparator.naturalOrder())
                .map(BigDecimal::valueOf)
                .orElse(null);
    }
}
