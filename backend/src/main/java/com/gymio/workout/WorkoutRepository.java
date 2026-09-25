package com.gymio.workout;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkoutRepository extends JpaRepository<Workout, UUID> {

    Page<Workout> findByOwnerUserId(UUID ownerUserId, Pageable pageable);

    Optional<Workout> findByIdAndOwnerUserId(UUID id, UUID ownerUserId);
}
