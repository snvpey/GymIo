package com.gymio.achievement;

import com.gymio.achievement.dto.AchievementResponse;
import com.gymio.achievement.dto.AchievementSummaryResponse;
import com.gymio.common.enums.AchievementCategory;
import com.gymio.common.enums.SessionStatus;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.social.FollowRepository;
import com.gymio.social.FollowStatus;
import com.gymio.social.PostRepository;
import com.gymio.user.BodyMeasurementRepository;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AchievementService {

    private final WorkoutSessionRepository workoutSessionRepository;
    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final BodyMeasurementRepository bodyMeasurementRepository;
    private final FollowRepository followRepository;
    private final PostRepository postRepository;
    private final UserRepository userRepository;

    public AchievementService(
            WorkoutSessionRepository workoutSessionRepository,
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            BodyMeasurementRepository bodyMeasurementRepository,
            FollowRepository followRepository,
            PostRepository postRepository,
            UserRepository userRepository) {
        this.workoutSessionRepository = workoutSessionRepository;
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.bodyMeasurementRepository = bodyMeasurementRepository;
        this.followRepository = followRepository;
        this.postRepository = postRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<AchievementResponse> getAchievements(UUID userId) {
        Map<AchievementCategory, Long> currentValues = computeCurrentValues(userId);
        Map<String, Long> starterValues =
                computeStarterValues(userId, currentValues.get(AchievementCategory.WORKOUT_COUNT));
        return AchievementCatalog.all().stream()
                .map(def -> toResponse(
                        def,
                        def.category() == AchievementCategory.STARTER
                                ? starterValues.get(def.code())
                                : currentValues.get(def.category())))
                .toList();
    }

    /**
     * GYM-243: current value of each starter achievement, from the same data as the « Défi de
     * démarrage » card: completed sessions, accepted follows, profile photo, weekly goal, posts.
     */
    private Map<String, Long> computeStarterValues(UUID userId, long completedSessions) {
        User user = userRepository.findById(userId).orElse(null);
        boolean hasPhoto = user != null && user.getAvatarUrl() != null && !user.getAvatarUrl().isBlank();
        boolean hasWeeklyGoal = user != null && user.getGoalSessionsPerWeek() != null;
        return Map.of(
                AchievementCatalog.STARTER_FIRST_SESSION,
                completedSessions,
                AchievementCatalog.STARTER_FOLLOW_3,
                followRepository.countByFollowerIdAndStatus(userId, FollowStatus.ACCEPTED),
                AchievementCatalog.STARTER_PROFILE_PHOTO,
                hasPhoto ? 1L : 0L,
                AchievementCatalog.STARTER_WEEKLY_GOAL,
                hasWeeklyGoal ? 1L : 0L,
                AchievementCatalog.STARTER_FIRST_POST,
                postRepository.countByAuthor_Id(userId));
    }

    @Transactional(readOnly = true)
    public AchievementSummaryResponse getSummary(UUID userId) {
        List<AchievementResponse> achievements = getAchievements(userId);

        long totalUnlocked = achievements.stream().filter(AchievementResponse::unlocked).count();
        Map<Integer, Long> unlockedCountByTier = achievements.stream()
                .filter(AchievementResponse::unlocked)
                .collect(Collectors.groupingBy(AchievementResponse::tier, Collectors.counting()));

        List<AchievementResponse> highestUnlockedPerCategory = achievements.stream()
                .filter(AchievementResponse::unlocked)
                .collect(Collectors.groupingBy(AchievementResponse::category))
                .values()
                .stream()
                .map(list -> list.stream().max(Comparator.comparingLong(AchievementResponse::threshold)).orElseThrow())
                .toList();

        return new AchievementSummaryResponse(
                totalUnlocked, AchievementCatalog.all().size(), unlockedCountByTier, highestUnlockedPerCategory);
    }

    private AchievementResponse toResponse(AchievementDefinition def, long currentValue) {
        return new AchievementResponse(
                def.code(), def.category(), def.tier(), def.threshold(), currentValue, currentValue >= def.threshold());
    }

    private Map<AchievementCategory, Long> computeCurrentValues(UUID userId) {
        List<SessionExercise> performedSlots = performedSlots(userId);

        return Map.of(
                AchievementCategory.WORKOUT_COUNT,
                workoutSessionRepository.countByUserIdAndStatus(userId, SessionStatus.COMPLETED),
                AchievementCategory.STREAK_WEEKS,
                computeStreakWeeks(
                        workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED),
                        LocalDate.now(ZoneOffset.UTC)),
                AchievementCategory.EXERCISE_VARIETY,
                (long) performedSlots.stream().map(slot -> slot.getExercise().getId()).collect(Collectors.toSet()).size(),
                AchievementCategory.BODY_TRACKING,
                bodyMeasurementRepository.countByUserId(userId),
                AchievementCategory.STRENGTH_VOLUME,
                totalVolumeKg(performedSlots));
    }

    /** Session slots with at least one recorded {@code Set} — "planned" alone never counts (prévu ≠ réalisé). */
    private List<SessionExercise> performedSlots(UUID userId) {
        List<SessionExercise> allSlots = sessionExerciseRepository.findBySession_UserId(userId);
        if (allSlots.isEmpty()) {
            return List.of();
        }
        Set<UUID> slotIdsWithSets = setRepository
                .findBySessionExerciseIdIn(allSlots.stream().map(SessionExercise::getId).toList())
                .stream()
                .map(set -> set.getSessionExercise().getId())
                .collect(Collectors.toSet());
        return allSlots.stream().filter(slot -> slotIdsWithSets.contains(slot.getId())).toList();
    }

    private long totalVolumeKg(List<SessionExercise> performedSlots) {
        List<UUID> slotIds = performedSlots.stream().map(SessionExercise::getId).toList();
        if (slotIds.isEmpty()) {
            return 0;
        }
        return setRepository.findBySessionExerciseIdIn(slotIds).stream()
                .map(com.gymio.session.Set::getEstimatedTotalLoadKg)
                .filter(java.util.Objects::nonNull)
                .mapToLong(BigDecimal::longValue)
                .sum();
    }

    /**
     * Current streak in consecutive ISO weeks (Monday-start) with at least one COMPLETED session,
     * anchored at the most recent qualifying week (this week or last week — an ongoing week that
     * hasn't had a session yet doesn't break a streak still alive as of last week).
     */
    static long computeStreakWeeks(List<com.gymio.session.WorkoutSession> completedSessions, LocalDate today) {
        Set<LocalDate> weekStarts = completedSessions.stream()
                .map(s -> s.getStartedAt().atZone(ZoneOffset.UTC).toLocalDate().with(DayOfWeek.MONDAY))
                .collect(Collectors.toSet());
        if (weekStarts.isEmpty()) {
            return 0;
        }

        LocalDate cursor = today.with(DayOfWeek.MONDAY);
        if (!weekStarts.contains(cursor)) {
            LocalDate lastWeek = cursor.minusWeeks(1);
            if (!weekStarts.contains(lastWeek)) {
                return 0;
            }
            cursor = lastWeek;
        }

        long streak = 0;
        while (weekStarts.contains(cursor)) {
            streak++;
            cursor = cursor.minusWeeks(1);
        }
        return streak;
    }
}
