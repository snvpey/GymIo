package com.gymio.session.dto;

import java.util.List;
import java.util.UUID;

public record SessionExerciseResponse(
        UUID sessionExerciseId,
        UUID exerciseId,
        String exerciseCode,
        String exerciseName,
        int orderIndex,
        Integer plannedRestSeconds,
        List<SetResponse> sets) {}
