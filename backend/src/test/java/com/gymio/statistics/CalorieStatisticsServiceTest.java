package com.gymio.statistics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.exercise.Exercise;
import com.gymio.session.SessionExercise;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSession;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.statistics.dto.CalorieStatisticsResponse;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class CalorieStatisticsServiceTest {

    @Mock
    private SetRepository setRepository;

    @Mock
    private WorkoutSessionRepository workoutSessionRepository;

    private CalorieStatisticsService service;

    @BeforeEach
    void setUp() {
        service = new CalorieStatisticsService(setRepository, workoutSessionRepository);
    }

    private static Set set(WorkoutSession session, String caloriesPerMinute, Integer repetitions, Integer durationSeconds) {
        Exercise exercise = new Exercise();
        exercise.setEstimatedCaloriesPerMinute(caloriesPerMinute == null ? null : new BigDecimal(caloriesPerMinute));
        SessionExercise sessionExercise = new SessionExercise();
        sessionExercise.setSession(session);
        sessionExercise.setExercise(exercise);
        Set set = new Set();
        set.setSessionExercise(sessionExercise);
        set.setRepetitions(repetitions);
        set.setDurationSeconds(durationSeconds);
        return set;
    }

    private static WorkoutSession session(String startedAt) {
        WorkoutSession session = new WorkoutSession();
        session.setStatus(SessionStatus.COMPLETED);
        session.setStartedAt(Instant.parse(startedAt));
        return session;
    }

    @Test
    void sumsEstimableSetsPerDayAndOverThePeriod() {
        UUID userId = UUID.randomUUID();
        WorkoutSession monday = session("2026-10-05T18:00:00Z");
        WorkoutSession wednesday = session("2026-10-07T07:30:00Z");

        when(workoutSessionRepository.findByUserIdAndStatusAndStartedAtBetween(
                        eq(userId), eq(SessionStatus.COMPLETED), any(), any()))
                .thenReturn(List.of(monday, wednesday));
        when(setRepository
                        .findBySessionExercise_Session_UserIdAndSessionExercise_Session_StatusAndSessionExercise_Session_StartedAtBetween(
                                eq(userId), eq(SessionStatus.COMPLETED), any(), any()))
                .thenReturn(List.of(
                        set(monday, "8", null, 60), // 8.0
                        set(monday, "6", 10, null), // 3.0
                        set(monday, null, 10, null), // non estimable
                        set(wednesday, "10", null, 30))); // 5.0

        CalorieStatisticsResponse response =
                service.getCalories(userId, LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 31));

        assertThat(response.sessionsCount()).isEqualTo(2);
        assertThat(response.estimatedCalories()).isEqualByComparingTo("16.0");
        assertThat(response.days()).hasSize(2);
        assertThat(response.days().get(0).date()).isEqualTo(LocalDate.of(2026, 10, 5));
        assertThat(response.days().get(0).estimatedCalories()).isEqualByComparingTo("11.0");
        assertThat(response.days().get(1).date()).isEqualTo(LocalDate.of(2026, 10, 7));
        assertThat(response.days().get(1).estimatedCalories()).isEqualByComparingTo("5.0");
    }

    @Test
    void nothingEstimable_returnsNullTotalNotZero() {
        UUID userId = UUID.randomUUID();
        when(workoutSessionRepository.findByUserIdAndStatusAndStartedAtBetween(any(), any(), any(), any()))
                .thenReturn(List.of());
        when(setRepository
                        .findBySessionExercise_Session_UserIdAndSessionExercise_Session_StatusAndSessionExercise_Session_StartedAtBetween(
                                any(), any(), any(), any()))
                .thenReturn(List.of());

        CalorieStatisticsResponse response =
                service.getCalories(userId, LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 1));

        assertThat(response.estimatedCalories()).isNull();
        assertThat(response.days()).isEmpty();
        assertThat(response.sessionsCount()).isZero();
    }

    @Test
    void rejectsReversedOrTooLongPeriod() {
        UUID userId = UUID.randomUUID();
        assertThatThrownBy(() -> service.getCalories(userId, LocalDate.of(2026, 10, 2), LocalDate.of(2026, 10, 1)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode())
                        .isEqualTo("statistics.invalid-period"));
        assertThatThrownBy(() -> service.getCalories(userId, LocalDate.of(2025, 1, 1), LocalDate.of(2026, 1, 2)))
                .isInstanceOf(BusinessRuleException.class);
        verifyNoInteractions(setRepository, workoutSessionRepository);
    }
}
