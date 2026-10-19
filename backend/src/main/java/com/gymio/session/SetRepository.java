package com.gymio.session;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SetRepository extends JpaRepository<Set, UUID> {

    List<Set> findBySessionExerciseIdOrderByOrderIndex(UUID sessionExerciseId);

    List<Set> findBySessionExerciseIdIn(List<UUID> sessionExerciseIds);

    Optional<Set> findBySessionExerciseIdAndClientRequestId(UUID sessionExerciseId, UUID clientRequestId);
}
