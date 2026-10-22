package com.gymio.session.dto;

import com.gymio.common.enums.SessionStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SessionDetailResponse(
        UUID id,
        UUID workoutId,
        String workoutName,
        SessionStatus status,
        Instant startedAt,
        Instant endedAt,
        List<SessionExerciseResponse> exercises,
        /** Somme des estimations des exercices (KAN-62), {@code null} si aucune n'est estimable. */
        BigDecimal estimatedCalories) {}
