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

    /** Ids of the user's shared sessions, for the data export (GYM-178). */
    @org.springframework.data.jpa.repository.Query(
            "select s.id from WorkoutSession s where s.user.id = :userId and s.shared = true order by s.startedAt")
    List<UUID> findIdsByUserIdAndSharedTrue(@org.springframework.data.repository.query.Param("userId") UUID userId);

    /** Photos of the user's sessions (GYM-208), for the account deletion. */
    @org.springframework.data.jpa.repository.Query(
            "select s.photoUrl from WorkoutSession s where s.user.id = :userId and s.photoUrl is not null")
    List<String> findPhotoUrlsByUserId(@org.springframework.data.repository.query.Param("userId") UUID userId);

    /** Activity feed (GYM-167): shared sessions with the given status of the given users. */
    Page<WorkoutSession> findByUser_IdInAndStatusAndSharedTrue(
            java.util.Collection<UUID> userIds, SessionStatus status, Pageable pageable);

    /** Home feed (GYM-201): shared sessions ended before {@code before}, order and size from the pageable. */
    List<WorkoutSession> findByUser_IdInAndStatusAndSharedTrueAndEndedAtBefore(
            java.util.Collection<UUID> userIds, SessionStatus status, Instant before, Pageable pageable);

    List<WorkoutSession> findByUserIdAndStatusAndStartedAtBetween(
            UUID userId, SessionStatus status, Instant from, Instant to);
}
