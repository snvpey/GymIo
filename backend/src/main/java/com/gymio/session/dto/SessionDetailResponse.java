package com.gymio.session.dto;

import com.gymio.common.enums.SessionStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.UnaryOperator;

public record SessionDetailResponse(
        UUID id,
        UUID workoutId,
        String workoutName,
        SessionStatus status,
        Instant startedAt,
        Instant endedAt,
        List<SessionExerciseResponse> exercises,
        /** Somme des estimations des exercices (KAN-62), {@code null} si aucune n'est estimable. */
        BigDecimal estimatedCalories,
        /** Photo de fin de séance (GYM-208), {@code null} sans photo. Signée par le contrôleur. */
        String photoUrl) {

    public SessionDetailResponse withPhotoUrl(UnaryOperator<String> mapper) {
        return photoUrl == null
                ? this
                : new SessionDetailResponse(
                        id, workoutId, workoutName, status, startedAt, endedAt, exercises, estimatedCalories, mapper.apply(photoUrl));
    }
}
