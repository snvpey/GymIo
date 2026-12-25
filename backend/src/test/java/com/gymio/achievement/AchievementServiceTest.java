package com.gymio.achievement;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.gymio.achievement.dto.AchievementResponse;
import com.gymio.achievement.dto.AchievementSummaryResponse;
import com.gymio.common.enums.AchievementCategory;
import com.gymio.common.enums.SessionStatus;
import com.gymio.exercise.Exercise;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSession;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.social.FollowRepository;
import com.gymio.social.FollowStatus;
import com.gymio.social.PostRepository;
import com.gymio.user.BodyMeasurementRepository;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AchievementServiceTest {

    @Mock
    private WorkoutSessionRepository workoutSessionRepository;

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private SetRepository setRepository;

    @Mock
    private BodyMeasurementRepository bodyMeasurementRepository;

    @Mock
    private FollowRepository followRepository;

    @Mock
    private PostRepository postRepository;

    @Mock
    private UserRepository userRepository;

    private AchievementService service;

    @BeforeEach
    void setUp() {
        service = new AchievementService(
                workoutSessionRepository,
                sessionExerciseRepository,
                setRepository,
                bodyMeasurementRepository,
                followRepository,
                postRepository,
                userRepository);
    }

    private static void setId(Object entity, UUID id) {
        try {
            var field = entity.getClass().getDeclaredField("id");
            field.setAccessible(true);
            field.set(entity, id);
        } catch (ReflectiveOperationException e) {
            throw new RuntimeException(e);
        }
    }

    @Test
    void catalog_hasOneHundredTieredEntriesFiveCategoriesTwentyEachPlusFiveStarters() {
        List<AchievementDefinition> all = AchievementCatalog.all();

        assertThat(all).hasSize(105);
        for (AchievementCategory category : AchievementCategory.values()) {
            if (category == AchievementCategory.STARTER) {
                continue;
            }
            List<AchievementDefinition> forCategory =
                    all.stream().filter(d -> d.category() == category).toList();
            assertThat(forCategory).hasSize(20);
            assertThat(forCategory.stream().map(AchievementDefinition::tier).distinct().sorted().toList())
                    .containsExactly(1, 2, 3, 4, 5);
            for (int tier = 1; tier <= 5; tier++) {
                int finalTier = tier;
                assertThat(forCategory.stream().filter(d -> d.tier() == finalTier).count()).isEqualTo(4);
            }
        }
    }

    @Test
    void computeStreakWeeks_countsConsecutiveWeeksIncludingCurrentWeek() {
        LocalDate today = LocalDate.of(2026, 9, 19); // a Saturday
        LocalDate thisMonday = today.with(DayOfWeek.MONDAY);

        List<WorkoutSession> sessions = Arrays.asList(
                sessionStartedOn(thisMonday), sessionStartedOn(thisMonday.minusWeeks(1)), sessionStartedOn(thisMonday.minusWeeks(2)));

        assertThat(AchievementService.computeStreakWeeks(sessions, today)).isEqualTo(3);
    }

    @Test
    void computeStreakWeeks_countsFromLastWeekWhenCurrentWeekHasNoSessionYet() {
        LocalDate today = LocalDate.of(2026, 9, 19);
        LocalDate thisMonday = today.with(DayOfWeek.MONDAY);

        List<WorkoutSession> sessions =
                List.of(sessionStartedOn(thisMonday.minusWeeks(1)), sessionStartedOn(thisMonday.minusWeeks(2)));

        assertThat(AchievementService.computeStreakWeeks(sessions, today)).isEqualTo(2);
    }

    @Test
    void computeStreakWeeks_stopsAtGap() {
        LocalDate today = LocalDate.of(2026, 9, 19);
        LocalDate thisMonday = today.with(DayOfWeek.MONDAY);

        List<WorkoutSession> sessions = List.of(sessionStartedOn(thisMonday), sessionStartedOn(thisMonday.minusWeeks(3)));

        assertThat(AchievementService.computeStreakWeeks(sessions, today)).isEqualTo(1);
    }

    @Test
    void computeStreakWeeks_zeroWhenNoSessions() {
        assertThat(AchievementService.computeStreakWeeks(List.of(), LocalDate.of(2026, 9, 19))).isEqualTo(0);
    }

    @Test
    void getAchievements_unlocksExactlyThresholdsAtOrBelowCurrentCount() {
        UUID userId = UUID.randomUUID();
        when(workoutSessionRepository.countByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(10L);
        when(workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(List.of());
        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of());
        when(bodyMeasurementRepository.countByUserId(userId)).thenReturn(0L);

        List<AchievementResponse> achievements = service.getAchievements(userId);

        List<AchievementResponse> workoutCountAchievements = achievements.stream()
                .filter(a -> a.category() == AchievementCategory.WORKOUT_COUNT)
                .toList();
        assertThat(workoutCountAchievements).hasSize(20);
        assertThat(workoutCountAchievements.stream().filter(AchievementResponse::unlocked).map(AchievementResponse::threshold))
                .containsExactlyInAnyOrder(1L, 5L, 10L);
        assertThat(workoutCountAchievements.stream().noneMatch(a -> a.unlocked() && a.threshold() > 10)).isTrue();
    }

    @Test
    void getSummary_highestUnlockedPerCategoryPicksMaxThreshold() {
        UUID userId = UUID.randomUUID();
        when(workoutSessionRepository.countByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(20L);
        when(workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(List.of());
        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of());
        when(bodyMeasurementRepository.countByUserId(userId)).thenReturn(0L);

        AchievementSummaryResponse summary = service.getSummary(userId);

        AchievementResponse highestWorkoutCount = summary.highestUnlockedPerCategory().stream()
                .filter(a -> a.category() == AchievementCategory.WORKOUT_COUNT)
                .findFirst()
                .orElseThrow();
        assertThat(highestWorkoutCount.threshold()).isEqualTo(20L);
        assertThat(summary.totalCount()).isEqualTo(105L);
    }

    @Test
    void getAchievements_exerciseVarietyAndVolumeCountOnlyPerformedSlots() {
        UUID userId = UUID.randomUUID();
        UUID exerciseAId = UUID.randomUUID();
        UUID exerciseBId = UUID.randomUUID();

        SessionExercise performed = sessionExerciseFor(exerciseAId);
        SessionExercise plannedOnly = sessionExerciseFor(exerciseBId);

        when(workoutSessionRepository.countByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(0L);
        when(workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(List.of());
        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of(performed, plannedOnly));
        when(setRepository.findBySessionExerciseIdIn(any())).thenReturn(List.of(setWithLoad(performed, new BigDecimal("100"))));
        when(bodyMeasurementRepository.countByUserId(userId)).thenReturn(0L);

        List<AchievementResponse> achievements = service.getAchievements(userId);

        AchievementResponse variety1 = achievements.stream()
                .filter(a -> a.category() == AchievementCategory.EXERCISE_VARIETY && a.threshold() == 1)
                .findFirst()
                .orElseThrow();
        assertThat(variety1.unlocked()).isTrue();
        assertThat(variety1.currentValue()).isEqualTo(1);

        AchievementResponse variety2 = achievements.stream()
                .filter(a -> a.category() == AchievementCategory.EXERCISE_VARIETY && a.threshold() == 2)
                .findFirst()
                .orElseThrow();
        assertThat(variety2.unlocked()).isFalse();

        AchievementResponse volume500 = achievements.stream()
                .filter(a -> a.category() == AchievementCategory.STRENGTH_VOLUME && a.threshold() == 500)
                .findFirst()
                .orElseThrow();
        assertThat(volume500.unlocked()).isFalse();
        assertThat(volume500.currentValue()).isEqualTo(100);
    }

    @Test
    void catalog_starterAchievementsAreFiveTierOneWithoutAnyWeightStep() {
        List<AchievementDefinition> starters = AchievementCatalog.all().stream()
                .filter(d -> d.category() == AchievementCategory.STARTER)
                .toList();

        assertThat(starters)
                .extracting(AchievementDefinition::code)
                .containsExactly(
                        "STARTER_FIRST_SESSION",
                        "STARTER_FOLLOW_3",
                        "STARTER_PROFILE_PHOTO",
                        "STARTER_WEEKLY_GOAL",
                        "STARTER_FIRST_POST");
        assertThat(starters).allMatch(d -> d.tier() == 1);
        assertThat(starters).noneMatch(d -> d.code().contains("WEIGHT") || d.code().contains("BODY"));
    }

    @Test
    void getAchievements_starterAchievementsLockedForANewAccount() {
        UUID userId = UUID.randomUUID();
        stubEmptyTrainingData(userId, 0L);
        when(userRepository.findById(userId)).thenReturn(Optional.of(new User()));

        List<AchievementResponse> starters = starters(service.getAchievements(userId));

        assertThat(starters).hasSize(5).noneMatch(AchievementResponse::unlocked);
    }

    @Test
    void getAchievements_starterAchievementsUnlockWhenEachStepIsDone() {
        UUID userId = UUID.randomUUID();
        stubEmptyTrainingData(userId, 1L);
        User user = new User();
        user.setAvatarUrl("https://cdn.example/avatar.jpg");
        user.setSessionGoals(3, null, null);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(followRepository.countByFollowerIdAndStatus(userId, FollowStatus.ACCEPTED)).thenReturn(3L);
        when(postRepository.countByAuthor_Id(userId)).thenReturn(1L);

        List<AchievementResponse> starters = starters(service.getAchievements(userId));

        assertThat(starters).hasSize(5).allMatch(AchievementResponse::unlocked);
    }

    @Test
    void getAchievements_followStarterNeedsThreeAcceptedFollows() {
        UUID userId = UUID.randomUUID();
        stubEmptyTrainingData(userId, 0L);
        when(userRepository.findById(userId)).thenReturn(Optional.of(new User()));
        when(followRepository.countByFollowerIdAndStatus(userId, FollowStatus.ACCEPTED)).thenReturn(2L);

        AchievementResponse follow = starters(service.getAchievements(userId)).stream()
                .filter(a -> a.code().equals("STARTER_FOLLOW_3"))
                .findFirst()
                .orElseThrow();

        assertThat(follow.unlocked()).isFalse();
        assertThat(follow.currentValue()).isEqualTo(2);
        assertThat(follow.threshold()).isEqualTo(3);
    }

    @Test
    void getAchievements_blankAvatarDoesNotUnlockThePhotoStarter() {
        UUID userId = UUID.randomUUID();
        stubEmptyTrainingData(userId, 0L);
        User user = new User();
        user.setAvatarUrl("  ");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        AchievementResponse photo = starters(service.getAchievements(userId)).stream()
                .filter(a -> a.code().equals("STARTER_PROFILE_PHOTO"))
                .findFirst()
                .orElseThrow();

        assertThat(photo.unlocked()).isFalse();
    }

    private void stubEmptyTrainingData(UUID userId, long completedSessions) {
        when(workoutSessionRepository.countByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(completedSessions);
        when(workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(List.of());
        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of());
        when(bodyMeasurementRepository.countByUserId(userId)).thenReturn(0L);
    }

    private static List<AchievementResponse> starters(List<AchievementResponse> achievements) {
        return achievements.stream().filter(a -> a.category() == AchievementCategory.STARTER).toList();
    }

    private static WorkoutSession sessionStartedOn(LocalDate date) {
        WorkoutSession session = new WorkoutSession();
        setId(session, UUID.randomUUID());
        session.setUser(new User());
        session.setStatus(SessionStatus.COMPLETED);
        session.setStartedAt(date.atStartOfDay(ZoneOffset.UTC).toInstant());
        return session;
    }

    private static SessionExercise sessionExerciseFor(UUID exerciseId) {
        SessionExercise se = new SessionExercise();
        setId(se, UUID.randomUUID());
        Exercise exercise = new Exercise();
        setId(exercise, exerciseId);
        se.setExercise(exercise);
        return se;
    }

    private static Set setWithLoad(SessionExercise sessionExercise, BigDecimal load) {
        Set set = new Set();
        set.setSessionExercise(sessionExercise);
        set.setEstimatedTotalLoadKg(load);
        set.setPerformedAt(Instant.now());
        return set;
    }
}
