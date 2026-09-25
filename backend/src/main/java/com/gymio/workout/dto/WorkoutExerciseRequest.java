package com.gymio.workout.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.util.UUID;

public record WorkoutExerciseRequest(
        @NotNull UUID exerciseId,
        @Positive Integer restSeconds,
        @Positive Integer targetSets,
        @Positive Integer targetReps,
        @Positive BigDecimal targetLoadKg,
        @Positive Integer targetDurationSeconds) {}
