package com.gymio.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseRepository;
import com.gymio.exercise.ExerciseTranslationRepository;
import com.gymio.session.dto.CalendarSummaryResponse;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.session.dto.StreakResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.workout.Workout;
import com.gymio.workout.WorkoutExercise;
import com.gymio.workout.WorkoutExerciseRepository;
import com.gymio.workout.WorkoutRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

@ExtendWith(MockitoExtension.class)
class WorkoutSessionServiceTest {

    @Mock
    private WorkoutSessionRepository workoutSessionRepository;

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private SetRepository setRepository;

    @Mock
    private WorkoutRepository workoutRepository;

    @Mock
    private WorkoutExerciseRepository workoutExerciseRepository;

    @Mock
    private ExerciseTranslationRepository exerciseTranslationRepository;

    @Mock
    private ExerciseRepository exerciseRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    private WorkoutSessionService service;

    @BeforeEach
    void setUp() {
        service = new WorkoutSessionService(
                workoutSessionRepository,
                sessionExerciseRepository,
                setRepository,
                workoutRepository,
                workoutExerciseRepository,
                exerciseTranslationRepository,
                exerciseRepository,
                userRepository,
                eventPublisher);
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
    void start_rejectsWhenAnotherSessionAlreadyInProgress() {
        UUID userId = UUID.randomUUID();
        when(workoutSessionRepository.existsByUserIdAndStatus(userId, SessionStatus.IN_PROGRESS)).thenReturn(true);

        assertThatThrownBy(() -> service.start(userId, new StartSessionRequest(UUID.randomUUID())))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex ->
                        assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo("session.already-in-progress"));
    }

    @Test
    void start_rejectsWorkoutNotOwnedByUser() {
        UUID userId = UUID.randomUUID();
        UUID workoutId = UUID.randomUUID();
        when(workoutSessionRepository.existsByUserIdAndStatus(userId, SessionStatus.IN_PROGRESS)).thenReturn(false);
        when(workoutRepository.findByIdAndOwnerUserId(workoutId, userId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.start(userId, new StartSessionRequest(workoutId)))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void start_snapshotsWorkoutExercisesIntoSessionExercises() {
        UUID userId = UUID.randomUUID();
        User user = new User();
        setId(user, userId);

        Workout workout = new Workout();
        setId(workout, UUID.randomUUID());
        workout.setName("Push day");

        Exercise exercise = new Exercise();
        setId(exercise, UUID.randomUUID());
        exercise.setCode("BENCH_PRESS");

        WorkoutExercise workoutExercise = new WorkoutExercise();
        workoutExercise.setExercise(exercise);
        workoutExercise.setOrderIndex(0);
        workoutExercise.setRestSeconds(90);

        when(workoutSessionRepository.existsByUserIdAndStatus(userId, SessionStatus.IN_PROGRESS)).thenReturn(false);
        when(workoutRepository.findByIdAndOwnerUserId(workout.getId(), userId)).thenReturn(Optional.of(workout));
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workoutSessionRepository.save(any(WorkoutSession.class))).thenAnswer(invocation -> {
            WorkoutSession session = invocation.getArgument(0);
            setId(session, UUID.randomUUID());
            return session;
        });
        when(workoutExerciseRepository.findByWorkoutIdOrderByOrderIndex(workout.getId())).thenReturn(List.of(workoutExercise));
        when(sessionExerciseRepository.findBySessionIdOrderByOrderIndex(any())).thenReturn(List.of());
        when(setRepository.findBySessionExerciseIdIn(any())).thenReturn(List.of());
        when(exerciseTranslationRepository.findByLocale("fr-FR")).thenReturn(List.of());

        SessionDetailResponse response = service.start(userId, new StartSessionRequest(workout.getId()));

        assertThat(response.status()).isEqualTo(SessionStatus.IN_PROGRESS);
        assertThat(response.workoutName()).isEqualTo("Push day");
    }

    @Test
    void complete_rejectsSessionNotInProgress() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        WorkoutSession session = new WorkoutSession();
        session.setStatus(SessionStatus.COMPLETED);

        when(workoutSessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));

        assertThatThrownBy(() -> service.complete(userId, sessionId))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(
                        ex -> assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo("session.not-in-progress"));
    }

    @Test
    void getDetail_exposesEstimatedCaloriesPerSetExerciseAndSession() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        WorkoutSession session = new WorkoutSession();
        setId(session, sessionId);
        session.setStatus(SessionStatus.COMPLETED);
        Workout workout = new Workout();
        setId(workout, UUID.randomUUID());
        workout.setName("Full body");
        session.setWorkout(workout);

        Exercise rowing = new Exercise();
        setId(rowing, UUID.randomUUID());
        rowing.setCode("ROWING");
        rowing.setEstimatedCaloriesPerMinute(new java.math.BigDecimal("10"));
        Exercise custom = new Exercise();
        setId(custom, UUID.randomUUID());
        custom.setCode("CUSTOM");

        SessionExercise rowingSlot = new SessionExercise();
        setId(rowingSlot, UUID.randomUUID());
        rowingSlot.setSession(session);
        rowingSlot.setExercise(rowing);
        SessionExercise customSlot = new SessionExercise();
        setId(customSlot, UUID.randomUUID());
        customSlot.setSession(session);
        customSlot.setExercise(custom);
        customSlot.setOrderIndex(1);

        Set rowingSet = new Set();
        setId(rowingSet, UUID.randomUUID());
        rowingSet.setSessionExercise(rowingSlot);
        rowingSet.setDurationSeconds(120);
        Set customSet = new Set();
        setId(customSet, UUID.randomUUID());
        customSet.setSessionExercise(customSlot);
        customSet.setRepetitions(10);

        when(workoutSessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findBySessionIdOrderByOrderIndex(sessionId))
                .thenReturn(List.of(rowingSlot, customSlot));
        when(exerciseTranslationRepository.findByLocale("fr-FR")).thenReturn(List.of());
        when(setRepository.findBySessionExerciseIdIn(any())).thenReturn(List.of(rowingSet, customSet));

        SessionDetailResponse response = service.getDetail(userId, sessionId);

        // 10 kcal/min x 2 min = 20 ; l'exercice sans kcal/min n'est pas estimable (null, pas 0).
        assertThat(response.exercises().get(0).sets().get(0).estimatedCalories()).isEqualByComparingTo("20.0");
        assertThat(response.exercises().get(0).estimatedCalories()).isEqualByComparingTo("20.0");
        assertThat(response.exercises().get(1).sets().get(0).estimatedCalories()).isNull();
        assertThat(response.exercises().get(1).estimatedCalories()).isNull();
        assertThat(response.estimatedCalories()).isEqualByComparingTo("20.0");
    }

    @Test
    void getDetail_deniedForNonOwner() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        when(workoutSessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getDetail(userId, sessionId)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void getCalendarSummary_aggregatesRealCompletedSessionsOnly() {
        UUID userId = UUID.randomUUID();

        // Two completed sessions in different ISO weeks of September 2026, each with a known
        // duration, plus a third with no endedAt (still in progress) that must not blow up the
        // duration sum. An IN_PROGRESS/CANCELLED session never reaches this list at all, since the
        // repository query itself is scoped to COMPLETED — mirrors getCalendarDays.
        WorkoutSession first = new WorkoutSession();
        first.setStatus(SessionStatus.COMPLETED);
        first.setStartedAt(Instant.parse("2026-09-03T18:00:00Z"));
        first.setEndedAt(Instant.parse("2026-09-03T19:15:00Z"));

        WorkoutSession second = new WorkoutSession();
        second.setStatus(SessionStatus.COMPLETED);
        second.setStartedAt(Instant.parse("2026-09-10T18:00:00Z"));
        second.setEndedAt(Instant.parse("2026-09-10T18:45:00Z"));

        // A third, different week again, with no endedAt (e.g. a data inconsistency) — must not
        // blow up the duration sum, only skip its own contribution.
        WorkoutSession stillOpen = new WorkoutSession();
        stillOpen.setStatus(SessionStatus.COMPLETED);
        stillOpen.setStartedAt(Instant.parse("2026-09-20T18:00:00Z"));
        stillOpen.setEndedAt(null);

        when(workoutSessionRepository.findByUserIdAndStatusAndStartedAtBetween(
                        eq(userId), eq(SessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(List.of(first, second, stillOpen));

        CalendarSummaryResponse response = service.getCalendarSummary(userId, 2026, 9);

        assertThat(response.sessionsCount()).isEqualTo(3);
        assertThat(response.totalDurationMinutes()).isEqualTo(75 + 45);
        assertThat(response.activeWeeksCount()).isEqualTo(3);
    }

    @Test
    void getStreaks_computesCurrentAndLongestFromRealSessionDays() {
        UUID userId = UUID.randomUUID();
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        // An older, longer streak (5 days) that ended well before today, plus a shorter run (2
        // days) ending today — the current streak must reflect only the run touching today, while
        // the longest streak must still pick up the earlier, longer one.
        List<WorkoutSession> sessions = List.of(
                sessionOn(today.minusDays(20)),
                sessionOn(today.minusDays(19)),
                sessionOn(today.minusDays(18)),
                sessionOn(today.minusDays(17)),
                sessionOn(today.minusDays(16)),
                sessionOn(today.minusDays(1)),
                sessionOn(today));

        when(workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(sessions);

        StreakResponse response = service.getStreaks(userId);

        assertThat(response.currentStreakDays()).isEqualTo(2);
        assertThat(response.longestStreakDays()).isEqualTo(5);
    }

    @Test
    void getStreaks_noCompletedSessionsYieldsZeroes() {
        UUID userId = UUID.randomUUID();
        when(workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(List.of());

        StreakResponse response = service.getStreaks(userId);

        assertThat(response.currentStreakDays()).isEqualTo(0);
        assertThat(response.longestStreakDays()).isEqualTo(0);
    }

    private static WorkoutSession sessionOn(LocalDate day) {
        WorkoutSession session = new WorkoutSession();
        session.setStatus(SessionStatus.COMPLETED);
        session.setStartedAt(day.atStartOfDay(ZoneOffset.UTC).plusSeconds(3600).toInstant());
        session.setEndedAt(session.getStartedAt().plusSeconds(1800));
        return session;
    }
}
