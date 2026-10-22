package com.gymio.session;

import com.gymio.common.enums.SessionStatus;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SetRepository extends JpaRepository<Set, UUID> {

    List<Set> findBySessionExerciseIdOrderByOrderIndex(UUID sessionExerciseId);

    List<Set> findBySessionExerciseIdIn(List<UUID> sessionExerciseIds);

    Optional<Set> findBySessionExerciseIdAndClientRequestId(UUID sessionExerciseId, UUID clientRequestId);

    /** Séries des séances de l'utilisateur au statut donné, démarrées dans [from, to] (calories sur une période, KAN-62). */
    List<Set> findBySessionExercise_Session_UserIdAndSessionExercise_Session_StatusAndSessionExercise_Session_StartedAtBetween(
            UUID userId, SessionStatus status, Instant from, Instant to);
}
