package com.gymio.workout.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record WorkoutExerciseResponse(
        UUID exerciseId,
        String exerciseCode,
        String exerciseName,
        int orderIndex,
        Integer restSeconds,
        Integer targetSets,
        Integer targetReps,
        BigDecimal targetLoadKg,
        Integer targetDurationSeconds) {}
