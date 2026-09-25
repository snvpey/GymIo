package com.gymio.session;

import com.gymio.common.enums.SessionStatus;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkoutSessionRepository extends JpaRepository<WorkoutSession, UUID> {

    Page<WorkoutSession> findByUserId(UUID userId, Pageable pageable);

    Optional<WorkoutSession> findByIdAndUserId(UUID id, UUID userId);

    boolean existsByUserIdAndStatus(UUID userId, SessionStatus status);

    boolean existsByWorkoutId(UUID workoutId);

    long countByUserIdAndStatus(UUID userId, SessionStatus status);

    List<WorkoutSession> findByUserIdAndStatus(UUID userId, SessionStatus status);

    List<WorkoutSession> findByUserIdAndStatusAndStartedAtBetween(
            UUID userId, SessionStatus status, Instant from, Instant to);
}
