package com.gymio.session.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record SessionExerciseResponse(
        UUID sessionExerciseId,
        UUID exerciseId,
        String exerciseCode,
        String exerciseName,
        int orderIndex,
        Integer plannedRestSeconds,
        List<SetResponse> sets,
        /** Somme des estimations des séries (KAN-62), {@code null} si aucune n'est estimable. */
        BigDecimal estimatedCalories) {}
