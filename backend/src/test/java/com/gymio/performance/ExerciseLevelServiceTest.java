package com.gymio.performance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.SessionStatus;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseService;
import com.gymio.exercise.ExerciseTranslation;
import com.gymio.exercise.ExerciseTranslationRepository;
import com.gymio.performance.dto.ExerciseLevelResponse;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSession;
import com.gymio.user.BodyMeasurement;
import com.gymio.user.BodyMeasurementRepository;
import com.gymio.user.User;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ExerciseLevelServiceTest {

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private SetRepository setRepository;

    @Mock
    private BodyMeasurementRepository bodyMeasurementRepository;

    @Mock
    private ExerciseTranslationRepository exerciseTranslationRepository;

    @Mock
    private ExerciseService exerciseService;

    private ExerciseLevelService service;

    private final UUID userId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new ExerciseLevelService(
                sessionExerciseRepository,
                setRepository,
                bodyMeasurementRepository,
                exerciseTranslationRepository,
                exerciseService,
                new ExerciseLevelCalculator(new EpleyOneRepMaxEstimator()));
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

    private static Exercise exercise(String code) {
        Exercise exercise = new Exercise();
        setId(exercise, UUID.randomUUID());
        exercise.setCode(code);
        exercise.setSystemExercise(true);
        return exercise;
    }

    private static SessionExercise sessionExercise(Exercise exercise, SessionStatus status) {
        WorkoutSession session = new WorkoutSession();
        setId(session, UUID.randomUUID());
        session.setUser(new User());
        session.setStartedAt(Instant.now());
        session.setStatus(status);

        SessionExercise se = new SessionExercise();
        setId(se, UUID.randomUUID());
        se.setSession(session);
        se.setExercise(exercise);
        return se;
    }

    private static Set weightedSet(SessionExercise se, int reps, String loadKg) {
        Set set = new Set();
        setId(set, UUID.randomUUID());
        set.setSessionExercise(se);
        set.setRepetitions(reps);
        set.setExternalLoadKg(new BigDecimal(loadKg));
        return set;
    }

    private static Set repsSet(SessionExercise se, int reps) {
        Set set = new Set();
        setId(set, UUID.randomUUID());
        set.setSessionExercise(se);
        set.setRepetitions(reps);
        return set;
    }

    private static ExerciseTranslation translation(Exercise exercise, String name) {
        ExerciseTranslation translation = new ExerciseTranslation();
        translation.setExercise(exercise);
        translation.setName(name);
        return translation;
    }

    private void bodyWeight(String kg) {
        BodyMeasurement measurement = new BodyMeasurement();
        measurement.setWeightKg(new BigDecimal(kg));
        when(bodyMeasurementRepository.findFirstByUserIdAndWeightKgIsNotNullOrderByMeasuredAtDesc(userId))
                .thenReturn(Optional.of(measurement));
    }

    @Test
    void getLevel_ignoresCancelledSessions_andCountsSessions() {
        Exercise bench = exercise("BENCH_PRESS");
        SessionExercise completed1 = sessionExercise(bench, SessionStatus.COMPLETED);
        SessionExercise completed2 = sessionExercise(bench, SessionStatus.COMPLETED);
        SessionExercise excluded = sessionExercise(bench, SessionStatus.CANCELLED);

        when(exerciseService.getVisibleExercise(userId, bench.getId())).thenReturn(bench);
        when(sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(bench.getId(), userId))
                .thenReturn(List.of(completed1, completed2, excluded));
        // Only the two counted session exercises are queried, the cancelled one never reaches the repository
        when(setRepository.findBySessionExerciseIdIn(List.of(completed1.getId(), completed2.getId())))
                .thenReturn(List.of(weightedSet(completed1, 5, "60"), weightedSet(completed2, 1, "70")));
        when(exerciseTranslationRepository.findByExerciseIdAndLocale(bench.getId(), "fr-FR"))
                .thenReturn(Optional.of(translation(bench, "Développé couché")));
        bodyWeight("80");

        ExerciseLevelResponse response = service.getLevel(userId, bench.getId());

        // best 1RM = 70.00 (5 x 60 -> 70.00 too) ; 70 / 80 = 0.88 -> INTERMEDIATE
        assertThat(response.exerciseName()).isEqualTo("Développé couché");
        assertThat(response.level()).isEqualTo(ExperienceLevel.INTERMEDIATE);
        assertThat(response.value()).isEqualByComparingTo("0.88");
        assertThat(response.sessionCount()).isEqualTo(2);
        assertThat(response.unavailableReason()).isNull();
    }

    @Test
    void getLevel_withoutSets_returnsNoData() {
        Exercise squat = exercise("SQUAT");
        when(exerciseService.getVisibleExercise(userId, squat.getId())).thenReturn(squat);
        when(sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(squat.getId(), userId))
                .thenReturn(List.of());
        when(exerciseTranslationRepository.findByExerciseIdAndLocale(squat.getId(), "fr-FR")).thenReturn(Optional.empty());
        when(bodyMeasurementRepository.findFirstByUserIdAndWeightKgIsNotNullOrderByMeasuredAtDesc(userId))
                .thenReturn(Optional.empty());

        ExerciseLevelResponse response = service.getLevel(userId, squat.getId());

        assertThat(response.exerciseName()).isEqualTo("SQUAT");
        assertThat(response.level()).isNull();
        assertThat(response.sessionCount()).isZero();
        assertThat(response.unavailableReason()).isEqualTo(ExerciseLevelUnavailableReason.NO_DATA);
    }

    @Test
    void getLevels_givesOneLevelPerExercise_independently() {
        Exercise bench = exercise("BENCH_PRESS");
        Exercise pullUp = exercise("PULL_UP");
        Exercise squat = exercise("SQUAT");
        SessionExercise benchSe = sessionExercise(bench, SessionStatus.COMPLETED);
        SessionExercise pullUpSe = sessionExercise(pullUp, SessionStatus.COMPLETED);
        SessionExercise squatEmpty = sessionExercise(squat, SessionStatus.IN_PROGRESS);

        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of(benchSe, pullUpSe, squatEmpty));
        when(setRepository.findBySessionExerciseIdIn(anyList()))
                .thenReturn(new ArrayList<>(List.of(weightedSet(benchSe, 1, "70"), repsSet(pullUpSe, 14))));
        when(exerciseTranslationRepository.findByLocale("fr-FR"))
                .thenReturn(List.of(translation(bench, "Développé couché"), translation(pullUp, "Traction")));
        bodyWeight("70");

        List<ExerciseLevelResponse> levels = service.getLevels(userId);

        // Squat has no set: not listed. Sorted by name.
        assertThat(levels).extracting(ExerciseLevelResponse::exerciseCode).containsExactly("BENCH_PRESS", "PULL_UP");
        assertThat(levels.get(0).level()).isEqualTo(ExperienceLevel.INTERMEDIATE);
        assertThat(levels.get(1).level()).isEqualTo(ExperienceLevel.ADVANCED);
        assertThat(levels.get(1).basis()).isEqualTo(ExerciseLevelBasis.MAX_REPETITIONS);
    }

    @Test
    void getLevels_withNoSession_isEmpty() {
        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of());

        assertThat(service.getLevels(userId)).isEmpty();
    }
}
