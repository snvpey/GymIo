package com.gymio.workout.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CreateOrUpdateWorkoutRequest(
        @NotBlank @Size(max = 150) String name,
        @Size(max = 2000) String description,
        @Positive Integer estimatedDurationMinutes,
        @NotEmpty @Valid List<WorkoutExerciseRequest> exercises) {}
