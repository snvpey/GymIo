package com.gymio.session;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SessionExerciseRepository extends JpaRepository<SessionExercise, UUID> {

    List<SessionExercise> findBySessionIdOrderByOrderIndex(UUID sessionId);

    /** All slots for this exercise across the user's sessions, most recent session first. */
    List<SessionExercise> findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(UUID exerciseId, UUID userId);

    /** All slots across all of the user's sessions, regardless of exercise — used for muscle statistics. */
    List<SessionExercise> findBySession_UserId(UUID userId);

    /**
     * All slots for this exercise across EVERY user — the one deliberately cross-user query in the
     * whole backend, isolated to {@code com.gymio.beta} (statistical comparison / inter-exercise
     * estimation). Callers must only ever derive anonymized aggregates from this — never return a
     * raw row identifying another user.
     */
    List<SessionExercise> findByExercise_Id(UUID exerciseId);
}
