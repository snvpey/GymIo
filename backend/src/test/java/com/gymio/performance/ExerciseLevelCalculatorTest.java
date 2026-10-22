package com.gymio.performance;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.session.Set;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

class ExerciseLevelCalculatorTest {

    private final ExerciseLevelCalculator calculator = new ExerciseLevelCalculator(new EpleyOneRepMaxEstimator());

    private static Set weighted(int reps, String loadKg) {
        Set set = new Set();
        set.setRepetitions(reps);
        set.setExternalLoadKg(new BigDecimal(loadKg));
        return set;
    }

    private static Set reps(int reps) {
        Set set = new Set();
        set.setRepetitions(reps);
        return set;
    }

    private static Set bodyweightReps(int reps, String extraKg, String bodyWeightKg) {
        Set set = new Set();
        set.setRepetitions(reps);
        set.setExternalLoadKg(extraKg == null ? null : new BigDecimal(extraKg));
        set.setBodyWeightAtSetKg(new BigDecimal(bodyWeightKg));
        return set;
    }

    private static Set timed(int seconds) {
        Set set = new Set();
        set.setDurationSeconds(seconds);
        return set;
    }

    @Test
    void noSets_isUnavailable() {
        ExerciseLevelResult result = calculator.calculate("BENCH_PRESS", List.of(), new BigDecimal("80"));

        assertThat(result.level()).isNull();
        assertThat(result.unavailableReason()).isEqualTo(ExerciseLevelUnavailableReason.NO_DATA);
    }

    @Test
    void benchPress_usesBestOneRepMaxOverBodyWeight() {
        // 80 kg x 5 -> Epley 1RM 93.33 ; 93.33 / 80 = 1.17 -> INTERMEDIATE (0.75 <= x < 1.25)
        ExerciseLevelResult result =
                calculator.calculate("BENCH_PRESS", List.of(weighted(10, "50"), weighted(5, "80")), new BigDecimal("80"));

        assertThat(result.basis()).isEqualTo(ExerciseLevelBasis.RELATIVE_STRENGTH);
        assertThat(result.value()).isEqualByComparingTo("1.17");
        assertThat(result.level()).isEqualTo(ExperienceLevel.INTERMEDIATE);
        assertThat(result.nextLevelThreshold()).isEqualByComparingTo("1.25");
        assertThat(result.unavailableReason()).isNull();
    }

    @Test
    void sameRatio_givesDifferentLevelsOnDifferentExercises() {
        // 1RM 70 kg at 70 kg body weight: ratio 1.00 is INTERMEDIATE on the bench, BEGINNER on the deadlift
        List<Set> sets = List.of(weighted(1, "70"));
        BigDecimal bodyWeight = new BigDecimal("70");

        assertThat(calculator.calculate("BENCH_PRESS", sets, bodyWeight).level()).isEqualTo(ExperienceLevel.INTERMEDIATE);
        assertThat(calculator.calculate("DEADLIFT", sets, bodyWeight).level()).isEqualTo(ExperienceLevel.BEGINNER);
    }

    @Test
    void squat_atAdvancedThreshold_isAdvanced_andHasNoNextThreshold() {
        ExerciseLevelResult result = calculator.calculate("SQUAT", List.of(weighted(1, "120")), new BigDecimal("80"));

        assertThat(result.value()).isEqualByComparingTo("1.50");
        assertThat(result.level()).isEqualTo(ExperienceLevel.ADVANCED);
        assertThat(result.nextLevelThreshold()).isNull();
    }

    @Test
    void weightedExercise_withoutBodyWeight_asksForIt() {
        ExerciseLevelResult result = calculator.calculate("BENCH_PRESS", List.of(weighted(5, "60")), null);

        assertThat(result.level()).isNull();
        assertThat(result.basis()).isEqualTo(ExerciseLevelBasis.RELATIVE_STRENGTH);
        assertThat(result.unavailableReason()).isEqualTo(ExerciseLevelUnavailableReason.BODY_WEIGHT_REQUIRED);
    }

    @Test
    void pullUp_usesMaxRepetitions_evenWhenWeighted() {
        ExerciseLevelResult result = calculator.calculate(
                "PULL_UP",
                List.of(bodyweightReps(8, null, "75"), bodyweightReps(13, null, "75"), bodyweightReps(5, "10", "75")),
                null);

        assertThat(result.basis()).isEqualTo(ExerciseLevelBasis.MAX_REPETITIONS);
        assertThat(result.value()).isEqualByComparingTo("13");
        assertThat(result.level()).isEqualTo(ExperienceLevel.ADVANCED);
    }

    @Test
    void plank_usesMaxDuration() {
        ExerciseLevelResult result = calculator.calculate("PLANK", List.of(timed(45), timed(90)), null);

        assertThat(result.basis()).isEqualTo(ExerciseLevelBasis.MAX_DURATION_SECONDS);
        assertThat(result.value()).isEqualByComparingTo("90");
        assertThat(result.level()).isEqualTo(ExperienceLevel.INTERMEDIATE);
        assertThat(result.nextLevelThreshold()).isEqualByComparingTo("180");
    }

    @Test
    void unknownExercise_withLoad_fallsBackOnDefaultRatio() {
        // 1RM 40 kg / 80 kg = 0.50 -> default INTERMEDIATE threshold
        ExerciseLevelResult result =
                calculator.calculate("OG_0042_CABLE_ROW", List.of(weighted(1, "40")), new BigDecimal("80"));

        assertThat(result.basis()).isEqualTo(ExerciseLevelBasis.RELATIVE_STRENGTH);
        assertThat(result.level()).isEqualTo(ExperienceLevel.INTERMEDIATE);
    }

    @Test
    void unknownBodyweightExercise_ignoresBodyWeightSetsForRatio_andUsesReps() {
        ExerciseLevelResult result =
                calculator.calculate("OG_0099_DIAMOND_PUSH_UP", List.of(bodyweightReps(6, "5", "70"), reps(30)), null);

        assertThat(result.basis()).isEqualTo(ExerciseLevelBasis.MAX_REPETITIONS);
        assertThat(result.value()).isEqualByComparingTo("30");
        assertThat(result.level()).isEqualTo(ExperienceLevel.ADVANCED);
    }

    @Test
    void specificStandardWithoutMatchingData_fallsBackOnDefaults() {
        // Bench press logged with reps only (no load): no ratio possible, default reps standard applies
        ExerciseLevelResult result = calculator.calculate("BENCH_PRESS", List.of(reps(10)), new BigDecimal("80"));

        assertThat(result.basis()).isEqualTo(ExerciseLevelBasis.MAX_REPETITIONS);
        assertThat(result.level()).isEqualTo(ExperienceLevel.BEGINNER);
    }

    @Test
    void setsWithoutAnyValue_areUnavailable() {
        ExerciseLevelResult result = calculator.calculate("SQUAT", List.of(new Set()), new BigDecimal("80"));

        assertThat(result.level()).isNull();
        assertThat(result.unavailableReason()).isEqualTo(ExerciseLevelUnavailableReason.NO_DATA);
    }
}
