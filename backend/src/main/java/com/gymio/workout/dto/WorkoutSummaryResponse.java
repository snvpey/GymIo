package com.gymio.workout.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record WorkoutSummaryResponse(
        UUID id,
        String name,
        String description,
        Integer estimatedDurationMinutes,
        int exerciseCount,
        List<String> targetedMuscleNames,
        Instant updatedAt) {}
