package com.gymio.session;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.exercise.Exercise;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class CalorieEstimatorTest {

    private static Exercise exercise(String caloriesPerMinute) {
        Exercise exercise = new Exercise();
        exercise.setEstimatedCaloriesPerMinute(caloriesPerMinute == null ? null : new BigDecimal(caloriesPerMinute));
        return exercise;
    }

    private static Set set(Exercise exercise, Integer repetitions, Integer durationSeconds) {
        SessionExercise sessionExercise = new SessionExercise();
        sessionExercise.setExercise(exercise);
        Set set = new Set();
        set.setSessionExercise(sessionExercise);
        set.setRepetitions(repetitions);
        set.setDurationSeconds(durationSeconds);
        return set;
    }

    @Test
    void durationSet_usesRealDuration() {
        // 8 kcal/min x 90 s = 12 kcal
        assertThat(CalorieEstimator.estimate(set(exercise("8"), null, 90))).isEqualByComparingTo("12.0");
    }

    @Test
    void repetitionSet_usesSecondsPerRepetition() {
        // 6 kcal/min x 10 reps x 3 s = 6 kcal x 30/60 = 3 kcal
        assertThat(CalorieEstimator.estimate(set(exercise("6"), 10, null))).isEqualByComparingTo("3.0");
    }

    @Test
    void durationWinsOverRepetitions() {
        assertThat(CalorieEstimator.estimate(set(exercise("6"), 10, 60))).isEqualByComparingTo("6.0");
    }

    @Test
    void resultIsRoundedToOneDecimal() {
        // 5 kcal/min x 7 s = 0.5833... kcal
        assertThat(CalorieEstimator.estimate(set(exercise("5"), null, 7))).isEqualByComparingTo("0.6");
    }

    @Test
    void exerciseWithoutCaloriesPerMinute_isNotEstimable() {
        assertThat(CalorieEstimator.estimate(set(exercise(null), 10, null))).isNull();
    }

    @Test
    void blankSet_isNotEstimable_neverZero() {
        assertThat(CalorieEstimator.estimate(set(exercise("8"), null, null))).isNull();
        assertThat(CalorieEstimator.estimate(set(exercise("8"), 0, 0))).isNull();
    }

    @Test
    void setWithoutSessionExercise_isNotEstimable() {
        assertThat(CalorieEstimator.estimate(new Set())).isNull();
        assertThat(CalorieEstimator.estimate((Set) null)).isNull();
    }

    @Test
    void sum_ignoresNullsAndReturnsNullWhenNothingEstimable() {
        assertThat(CalorieEstimator.sum(Arrays.asList(new BigDecimal("1.5"), null, new BigDecimal("2.25"))))
                .isEqualByComparingTo("3.8");
        assertThat(CalorieEstimator.sum(Arrays.asList((BigDecimal) null, null))).isNull();
        assertThat(CalorieEstimator.sum(List.of())).isNull();
    }
}
