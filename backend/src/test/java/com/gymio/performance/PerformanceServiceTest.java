package com.gymio.performance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseTranslation;
import com.gymio.exercise.ExerciseTranslationRepository;
import com.gymio.performance.dto.LastPerformanceResponse;
import com.gymio.performance.dto.PersonalRecordsResponse;
import com.gymio.performance.dto.TopRecordResponse;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSession;
import com.gymio.user.User;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class PerformanceServiceTest {

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private SetRepository setRepository;

    @Mock
    private ExerciseTranslationRepository exerciseTranslationRepository;

    private final OneRepMaxEstimator oneRepMaxEstimator = new EpleyOneRepMaxEstimator();

    private PerformanceService service;

    @BeforeEach
    void setUp() {
        service = new PerformanceService(
                sessionExerciseRepository, setRepository, oneRepMaxEstimator, exerciseTranslationRepository);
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

    private SessionExercise sessionExerciseAt(Instant startedAt) {
        return sessionExerciseFor(startedAt, exerciseWithCode(UUID.randomUUID(), "generic-exercise"));
    }

    private SessionExercise sessionExerciseFor(Instant startedAt, Exercise exercise) {
        WorkoutSession session = new WorkoutSession();
        setId(session, UUID.randomUUID());
        session.setUser(new User());
        session.setStartedAt(startedAt);

        SessionExercise se = new SessionExercise();
        setId(se, UUID.randomUUID());
        se.setSession(session);
        se.setExercise(exercise);
        return se;
    }

    private Exercise exerciseWithCode(UUID id, String code) {
        Exercise exercise = new Exercise();
        setId(exercise, id);
        exercise.setCode(code);
        return exercise;
    }

    private Set weightedRepsSet(int reps, BigDecimal externalLoad, BigDecimal totalLoad) {
        return weightedRepsSetAt(reps, externalLoad, totalLoad, Instant.now());
    }

    private Set weightedRepsSetAt(int reps, BigDecimal externalLoad, BigDecimal totalLoad, Instant performedAt) {
        Set set = new Set();
        set.setRepetitions(reps);
        set.setExternalLoadKg(externalLoad);
        set.setEstimatedTotalLoadKg(totalLoad);
        set.setPerformedAt(performedAt);
        return set;
    }

    @Test
    void getLastPerformance_skipsSessionExercisesWithoutSets() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise unperformed = sessionExerciseAt(Instant.now());
        SessionExercise performed = sessionExerciseAt(Instant.now().minus(1, ChronoUnit.DAYS));

        when(sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(exerciseId, userId))
                .thenReturn(List.of(unperformed, performed));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(unperformed.getId())).thenReturn(List.of());
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(performed.getId()))
                .thenReturn(List.of(weightedRepsSet(10, new BigDecimal("50"), new BigDecimal("50"))));

        LastPerformanceResponse response = service.getLastPerformance(userId, exerciseId);

        assertThat(response.sessionStartedAt()).isEqualTo(performed.getSession().getStartedAt());
        assertThat(response.sets()).hasSize(1);
    }

    @Test
    void getLastPerformance_returnsNullWhenNeverPerformed() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise unperformed = sessionExerciseAt(Instant.now());

        when(sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(exerciseId, userId))
                .thenReturn(List.of(unperformed));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(unperformed.getId())).thenReturn(List.of());

        assertThat(service.getLastPerformance(userId, exerciseId)).isNull();
    }

    @Test
    void getRecords_computesMaxAcrossAllSets() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise se1 = sessionExerciseAt(Instant.now().minus(2, ChronoUnit.DAYS));
        SessionExercise se2 = sessionExerciseAt(Instant.now());

        when(sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(exerciseId, userId))
                .thenReturn(List.of(se2, se1));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(se1.getId()))
                .thenReturn(List.of(weightedRepsSet(10, new BigDecimal("50"), new BigDecimal("50"))));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(se2.getId()))
                .thenReturn(List.of(weightedRepsSet(5, new BigDecimal("80"), new BigDecimal("80"))));

        PersonalRecordsResponse records = service.getRecords(userId, exerciseId);

        assertThat(records.maxExternalLoadKg()).isEqualTo(new BigDecimal("80"));
        assertThat(records.maxRepetitions()).isEqualTo(10);
        assertThat(records.maxVolumeTotalEstimatedKg()).isEqualTo(new BigDecimal("500"));
    }

    @Test
    void getRecords_ignoresTimeOnlySetsForVolumeAndOneRepMax() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise se = sessionExerciseAt(Instant.now());

        Set timeSet = new Set();
        timeSet.setDurationSeconds(60);

        when(sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(exerciseId, userId))
                .thenReturn(List.of(se));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(se.getId())).thenReturn(List.of(timeSet));

        PersonalRecordsResponse records = service.getRecords(userId, exerciseId);

        assertThat(records.maxDurationSeconds()).isEqualTo(60);
        assertThat(records.maxVolumeTotalEstimatedKg()).isNull();
        assertThat(records.maxEstimatedOneRepMaxKg()).isNull();
    }

    @Test
    void getProgression_excludesPointsOutsidePeriod() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise recent = sessionExerciseAt(Instant.now().minus(1, ChronoUnit.DAYS));
        SessionExercise old = sessionExerciseAt(Instant.now().minus(100, ChronoUnit.DAYS));

        when(sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(exerciseId, userId))
                .thenReturn(List.of(recent, old));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(recent.getId()))
                .thenReturn(List.of(weightedRepsSet(10, new BigDecimal("50"), new BigDecimal("50"))));

        var points = service.getProgression(userId, exerciseId, ProgressionMetric.MAX_EXTERNAL_LOAD_KG, ProgressionPeriod.THIRTY_DAYS);

        assertThat(points).hasSize(1);
        assertThat(points.get(0).value()).isEqualTo(new BigDecimal("50"));
    }

    @Test
    void getRecords_returnsAllNullsWhenNeverPerformed() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        when(sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(any(), any()))
                .thenReturn(List.of());

        PersonalRecordsResponse records = service.getRecords(userId, exerciseId);

        assertThat(records.maxExternalLoadKg()).isNull();
        assertThat(records.maxRepetitions()).isNull();
    }

    @Test
    void getTopRecords_ranksByEstimatedOneRepMaxAcrossExercises() {
        UUID userId = UUID.randomUUID();
        UUID squatId = UUID.randomUUID();
        UUID benchId = UUID.randomUUID();
        Exercise squat = exerciseWithCode(squatId, "squat");
        Exercise bench = exerciseWithCode(benchId, "bench-press");

        SessionExercise squatSession = sessionExerciseFor(Instant.now().minus(2, ChronoUnit.DAYS), squat);
        SessionExercise benchSession = sessionExerciseFor(Instant.now().minus(1, ChronoUnit.DAYS), bench);
        Instant benchPerformedAt = benchSession.getSession().getStartedAt();

        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of(squatSession, benchSession));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(squatSession.getId()))
                .thenReturn(List.of(weightedRepsSet(5, new BigDecimal("100"), new BigDecimal("100"))));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(benchSession.getId()))
                .thenReturn(List.of(weightedRepsSetAt(3, new BigDecimal("90"), new BigDecimal("90"), benchPerformedAt)));

        ExerciseTranslation squatTranslation = new ExerciseTranslation();
        squatTranslation.setExercise(squat);
        squatTranslation.setName("Squat");
        ExerciseTranslation benchTranslation = new ExerciseTranslation();
        benchTranslation.setExercise(bench);
        benchTranslation.setName("Développé couché");

        when(exerciseTranslationRepository.findByLocale("fr-FR"))
                .thenReturn(List.of(squatTranslation, benchTranslation));

        List<TopRecordResponse> topRecords = service.getTopRecords(userId, 5);

        assertThat(topRecords).hasSize(2);
        assertThat(topRecords.get(0).exerciseId()).isEqualTo(squatId);
        assertThat(topRecords.get(0).exerciseName()).isEqualTo("Squat");
        assertThat(topRecords.get(1).exerciseId()).isEqualTo(benchId);
        assertThat(topRecords.get(1).exerciseName()).isEqualTo("Développé couché");
        assertThat(topRecords.get(0).estimatedOneRepMaxKg())
                .isGreaterThan(topRecords.get(1).estimatedOneRepMaxKg());
        assertThat(topRecords.get(1).achievedAt()).isEqualTo(benchPerformedAt);
    }

    @Test
    void getTopRecords_skipsUnperformedExercisesAndSetsWithNoMeaningfulOneRepMax() {
        UUID userId = UUID.randomUUID();
        Exercise planked = exerciseWithCode(UUID.randomUUID(), "plank");
        SessionExercise plannedOnly = sessionExerciseFor(Instant.now(), planked);

        Exercise timeOnly = exerciseWithCode(UUID.randomUUID(), "farmers-carry");
        SessionExercise timeOnlySession = sessionExerciseFor(Instant.now(), timeOnly);
        Set timeSet = new Set();
        timeSet.setDurationSeconds(60);
        timeSet.setPerformedAt(Instant.now());

        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of(plannedOnly, timeOnlySession));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(plannedOnly.getId())).thenReturn(List.of());
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(timeOnlySession.getId())).thenReturn(List.of(timeSet));
        when(exerciseTranslationRepository.findByLocale("fr-FR")).thenReturn(List.of());

        assertThat(service.getTopRecords(userId, 5)).isEmpty();
    }

    @Test
    void getTopRecords_limitsResultCount() {
        UUID userId = UUID.randomUUID();
        List<SessionExercise> sessionExercises = new java.util.ArrayList<>();
        for (int i = 0; i < 3; i++) {
            Exercise exercise = exerciseWithCode(UUID.randomUUID(), "exercise-" + i);
            SessionExercise se = sessionExerciseFor(Instant.now(), exercise);
            sessionExercises.add(se);
            when(setRepository.findBySessionExerciseIdOrderByOrderIndex(se.getId()))
                    .thenReturn(List.of(weightedRepsSet(5, new BigDecimal(50 + i * 10), new BigDecimal(50 + i * 10))));
        }
        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(sessionExercises);
        when(exerciseTranslationRepository.findByLocale("fr-FR")).thenReturn(List.of());

        assertThat(service.getTopRecords(userId, 2)).hasSize(2);
    }
}
