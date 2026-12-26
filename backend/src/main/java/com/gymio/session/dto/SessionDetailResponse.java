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
        String photoUrl,
        /**
         * Fonte gagnée par la séance (GYM-215), renseignée seulement par la réponse de fin de
         * séance ; {@code null} partout ailleurs. 0 quand le plafond du jour est atteint.
         */
        Integer fonteEarned) {

    public SessionDetailResponse(
            UUID id,
            UUID workoutId,
            String workoutName,
            SessionStatus status,
            Instant startedAt,
            Instant endedAt,
            List<SessionExerciseResponse> exercises,
            BigDecimal estimatedCalories,
            String photoUrl) {
        this(id, workoutId, workoutName, status, startedAt, endedAt, exercises, estimatedCalories, photoUrl, null);
    }

    public SessionDetailResponse withPhotoUrl(UnaryOperator<String> mapper) {
        return photoUrl == null
                ? this
                : new SessionDetailResponse(
                        id,
                        workoutId,
                        workoutName,
                        status,
                        startedAt,
                        endedAt,
                        exercises,
                        estimatedCalories,
                        mapper.apply(photoUrl),
                        fonteEarned);
    }

    public SessionDetailResponse withFonteEarned(int earned) {
        return new SessionDetailResponse(
                id, workoutId, workoutName, status, startedAt, endedAt, exercises, estimatedCalories, photoUrl, earned);
    }
}
