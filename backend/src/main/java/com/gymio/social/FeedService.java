package com.gymio.social;

import com.gymio.common.enums.MuscleRole;
import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.exercise.ExerciseMuscle;
import com.gymio.exercise.ExerciseMuscleRepository;
import com.gymio.exercise.ExerciseTranslationRepository;
import com.gymio.performance.PerformanceService;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSession;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.social.dto.FeedItemResponse;
import com.gymio.social.dto.SessionSharingResponse;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Activity feed (GYM-167): the completed sessions the accounts the viewer follows (accepted
 * follows only) chose to share, most recent first. Nothing about weight or measurements: the
 * volume counts the external load only and records follow the public record rule.
 */
@Service
public class FeedService {

    static final int MAX_PAGE_SIZE = 50;
    private static final String LOCALE = "fr-FR";

    private final FollowRepository followRepository;
    private final WorkoutSessionRepository workoutSessionRepository;
    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final ExerciseMuscleRepository exerciseMuscleRepository;
    private final ExerciseTranslationRepository exerciseTranslationRepository;
    private final PerformanceService performanceService;

    public FeedService(
            FollowRepository followRepository,
            WorkoutSessionRepository workoutSessionRepository,
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            ExerciseMuscleRepository exerciseMuscleRepository,
            ExerciseTranslationRepository exerciseTranslationRepository,
            PerformanceService performanceService) {
        this.followRepository = followRepository;
        this.workoutSessionRepository = workoutSessionRepository;
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.exerciseMuscleRepository = exerciseMuscleRepository;
        this.exerciseTranslationRepository = exerciseTranslationRepository;
        this.performanceService = performanceService;
    }

    @Transactional(readOnly = true)
    public Page<FeedItemResponse> getFeed(UUID viewerId, int page, int size) {
        Pageable pageable = PageRequest.of(
                Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE), Sort.by(Sort.Direction.DESC, "endedAt"));
        List<UUID> followedIds = followRepository.findFollowedIds(viewerId, FollowStatus.ACCEPTED);
        if (followedIds.isEmpty()) {
            return Page.empty(pageable);
        }
        Page<WorkoutSession> sessions =
                workoutSessionRepository.findByUser_IdInAndStatusAndSharedTrue(followedIds, SessionStatus.COMPLETED, pageable);
        Map<UUID, String> exerciseNames = exerciseTranslationRepository.findByLocale(LOCALE).stream()
                .collect(Collectors.toMap(t -> t.getExercise().getId(), t -> t.getName(), (a, b) -> a));
        return sessions.map(session -> toItem(session, exerciseNames));
    }

    /** Changes whether one of the user's own completed sessions is in the feed. */
    @Transactional
    public SessionSharingResponse setSharing(UUID userId, UUID sessionId, boolean shared) {
        WorkoutSession session = workoutSessionRepository
                .findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Session not found"));
        if (session.getStatus() != SessionStatus.COMPLETED) {
            throw new BusinessRuleException("session.not-completed", "Only a completed session can be shared");
        }
        session.setShared(shared);
        return new SessionSharingResponse(session.getId(), session.isShared());
    }

    private FeedItemResponse toItem(WorkoutSession session, Map<UUID, String> exerciseNames) {
        List<SessionExercise> sessionExercises = sessionExerciseRepository.findBySessionIdOrderByOrderIndex(session.getId());
        List<Set> sets = sessionExercises.isEmpty()
                ? List.of()
                : setRepository.findBySessionExerciseIdIn(sessionExercises.stream().map(SessionExercise::getId).toList());
        List<UUID> exerciseIds =
                sessionExercises.stream().map(se -> se.getExercise().getId()).distinct().toList();
        // Same fallback as the records leaderboard: the code when an exercise has no translation.
        Map<UUID, String> codesById = sessionExercises.stream()
                .collect(Collectors.toMap(se -> se.getExercise().getId(), se -> se.getExercise().getCode(), (a, b) -> a));

        List<String> muscleCodes = exerciseIds.isEmpty()
                ? List.of()
                : exerciseMuscleRepository.findByExerciseIdIn(exerciseIds).stream()
                        .filter(em -> em.getRole() == MuscleRole.PRIMARY)
                        .map(ExerciseMuscle::getMuscle)
                        .map(muscle -> muscle.getCode())
                        .collect(Collectors.toCollection(LinkedHashSet::new))
                        .stream()
                        .toList();

        List<String> recordsBroken = performanceService
                .publicRecordsBrokenIn(session.getUser().getId(), session.getId(), session.getStartedAt())
                .stream()
                .map(id -> exerciseNames.getOrDefault(id, codesById.get(id)))
                .toList();

        Long durationSeconds = session.getEndedAt() == null
                ? null
                : Math.max(0, Duration.between(session.getStartedAt(), session.getEndedAt()).getSeconds());

        return new FeedItemResponse(
                session.getId(),
                session.getUser().getDisplayName(),
                session.getUser().getAvatarUrl(),
                session.getWorkout().getName(),
                session.getStartedAt(),
                session.getEndedAt(),
                durationSeconds,
                sets.size(),
                externalVolume(sets),
                recordsBroken,
                muscleCodes);
    }

    /** Sum of reps x external load, null when no set carries an external load (unknown, not 0). */
    static BigDecimal externalVolume(List<Set> sets) {
        BigDecimal total = BigDecimal.ZERO;
        boolean any = false;
        for (Set set : sets) {
            BigDecimal load = set.getExternalLoadKg();
            if (set.getRepetitions() == null || load == null || load.signum() <= 0) {
                continue;
            }
            total = total.add(load.multiply(BigDecimal.valueOf(set.getRepetitions())));
            any = true;
        }
        return any ? total : null;
    }
}
