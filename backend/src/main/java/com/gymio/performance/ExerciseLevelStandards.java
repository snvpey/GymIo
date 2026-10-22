package com.gymio.performance;

import static com.gymio.performance.ExerciseLevelBasis.MAX_DURATION_SECONDS;
import static com.gymio.performance.ExerciseLevelBasis.MAX_REPETITIONS;
import static com.gymio.performance.ExerciseLevelBasis.RELATIVE_STRENGTH;

import java.util.List;
import java.util.Map;

/**
 * Single place holding the per-exercise level thresholds (Besoin.txt section 9). Heuristic
 * reference values, not a medical or federation standard: they only have to rank a user
 * consistently on one exercise. Tuning them never needs a migration.
 *
 * <p>Exercises listed in {@link #BY_CODE} use their own standard. Every other exercise (custom
 * ones, the imported catalog) falls back on {@link #DEFAULTS}, tried in order, the first basis
 * the user has data for wins.
 */
public final class ExerciseLevelStandards {

    /** Ratios are best estimated 1RM / body weight, repetitions are per set, durations in seconds. */
    static final Map<String, ExerciseLevelStandard> BY_CODE = Map.of(
            "BENCH_PRESS", ExerciseLevelStandard.of(RELATIVE_STRENGTH, "0.75", "1.25"),
            "SQUAT", ExerciseLevelStandard.of(RELATIVE_STRENGTH, "1.00", "1.50"),
            "DEADLIFT", ExerciseLevelStandard.of(RELATIVE_STRENGTH, "1.25", "2.00"),
            "OVERHEAD_PRESS", ExerciseLevelStandard.of(RELATIVE_STRENGTH, "0.55", "0.80"),
            "BICEP_CURL", ExerciseLevelStandard.of(RELATIVE_STRENGTH, "0.40", "0.60"),
            "PULL_UP", ExerciseLevelStandard.of(MAX_REPETITIONS, "5", "12"),
            "PUSH_UP", ExerciseLevelStandard.of(MAX_REPETITIONS, "15", "35"),
            "TRICEPS_DIP", ExerciseLevelStandard.of(MAX_REPETITIONS, "8", "20"),
            "PLANK", ExerciseLevelStandard.of(MAX_DURATION_SECONDS, "60", "180"));

    static final List<ExerciseLevelStandard> DEFAULTS = List.of(
            ExerciseLevelStandard.of(RELATIVE_STRENGTH, "0.50", "1.00"),
            ExerciseLevelStandard.of(MAX_REPETITIONS, "12", "25"),
            ExerciseLevelStandard.of(MAX_DURATION_SECONDS, "60", "120"));

    private ExerciseLevelStandards() {}

    public static ExerciseLevelStandard forCode(String exerciseCode) {
        return exerciseCode == null ? null : BY_CODE.get(exerciseCode);
    }

    public static List<ExerciseLevelStandard> defaults() {
        return DEFAULTS;
    }
}
