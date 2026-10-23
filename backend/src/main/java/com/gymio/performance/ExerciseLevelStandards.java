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

    private static final ExerciseLevelStandard BENCH_PRESS = ExerciseLevelStandard.of(RELATIVE_STRENGTH, "0.75", "1.25");
    private static final ExerciseLevelStandard SQUAT = ExerciseLevelStandard.of(RELATIVE_STRENGTH, "1.00", "1.50");
    private static final ExerciseLevelStandard DEADLIFT = ExerciseLevelStandard.of(RELATIVE_STRENGTH, "1.25", "2.00");
    private static final ExerciseLevelStandard OVERHEAD_PRESS = ExerciseLevelStandard.of(RELATIVE_STRENGTH, "0.55", "0.80");
    private static final ExerciseLevelStandard BICEP_CURL = ExerciseLevelStandard.of(RELATIVE_STRENGTH, "0.40", "0.60");
    private static final ExerciseLevelStandard PULL_UP = ExerciseLevelStandard.of(MAX_REPETITIONS, "5", "12");
    private static final ExerciseLevelStandard PUSH_UP = ExerciseLevelStandard.of(MAX_REPETITIONS, "15", "35");
    private static final ExerciseLevelStandard TRICEPS_DIP = ExerciseLevelStandard.of(MAX_REPETITIONS, "8", "20");
    private static final ExerciseLevelStandard PLANK = ExerciseLevelStandard.of(MAX_DURATION_SECONDS, "60", "180");

    /**
     * Ratios are best estimated 1RM / body weight, repetitions are per set, durations in seconds.
     *
     * <p>Two code families point at the same standards: the hand-seeded codes (011, still used in
     * dev and by older workouts) and their openGym equivalents (017, {@code OG_<id>_<slug>}), which
     * are the only ones left in the catalogue outside dev since migration 020. Only exact
     * equivalents are mapped (same movement, same load logging); variants (dumbbells, assisted,
     * inclined...) keep the defaults. No openGym exercise is a plain plank: PLANK stays legacy only.
     */
    static final Map<String, ExerciseLevelStandard> BY_CODE = Map.ofEntries(
            Map.entry("BENCH_PRESS", BENCH_PRESS),
            Map.entry("OG_0025_BARBELL_BENCH_PRESS", BENCH_PRESS),
            Map.entry("SQUAT", SQUAT),
            Map.entry("OG_0043_BARBELL_FULL_SQUAT", SQUAT),
            Map.entry("DEADLIFT", DEADLIFT),
            Map.entry("OG_0032_BARBELL_DEADLIFT", DEADLIFT),
            Map.entry("OG_0117_BARBELL_SUMO_DEADLIFT", DEADLIFT),
            Map.entry("OVERHEAD_PRESS", OVERHEAD_PRESS),
            Map.entry("OG_0091_BARBELL_SEATED_OVERHEAD_PRESS", OVERHEAD_PRESS),
            Map.entry("OG_1457_BARBELL_STANDING_WIDE_MILITARY_PRESS", OVERHEAD_PRESS),
            Map.entry("BICEP_CURL", BICEP_CURL),
            Map.entry("OG_0031_BARBELL_CURL", BICEP_CURL),
            Map.entry("OG_0447_EZ_BARBELL_CURL", BICEP_CURL),
            Map.entry("PULL_UP", PULL_UP),
            Map.entry("OG_0652_PULL_UP", PULL_UP),
            Map.entry("OG_1429_WIDE_GRIP_PULL_UP", PULL_UP),
            Map.entry("OG_1326_CHIN_UP", PULL_UP),
            Map.entry("PUSH_UP", PUSH_UP),
            Map.entry("OG_0662_PUSH_UP", PUSH_UP),
            Map.entry("TRICEPS_DIP", TRICEPS_DIP),
            Map.entry("OG_0814_TRICEPS_DIP", TRICEPS_DIP),
            Map.entry("OG_0251_CHEST_DIP", TRICEPS_DIP),
            Map.entry("PLANK", PLANK));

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
