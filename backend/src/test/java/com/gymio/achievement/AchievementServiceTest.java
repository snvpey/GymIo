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
import com.gymio.user.BodyMeasurementRepository;
import com.gymio.user.User;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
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

    private AchievementService service;

    @BeforeEach
    void setUp() {
        service = new AchievementService(
                workoutSessionRepository, sessionExerciseRepository, setRepository, bodyMeasurementRepository);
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
    void catalog_hasExactlyOneHundredEntriesFiveCategoriesTwentyEach() {
        List<AchievementDefinition> all = AchievementCatalog.all();

        assertThat(all).hasSize(100);
        for (AchievementCategory category : AchievementCategory.values()) {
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
        assertThat(summary.totalCount()).isEqualTo(100L);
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
