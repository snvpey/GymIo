package com.gymio.workout.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record WorkoutDetailResponse(
        UUID id,
        String name,
        String description,
        Integer estimatedDurationMinutes,
        List<WorkoutExerciseResponse> exercises,
        List<String> targetedMuscleCodes,
        Instant createdAt,
        Instant updatedAt) {}
