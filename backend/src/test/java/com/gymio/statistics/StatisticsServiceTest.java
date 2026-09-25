package com.gymio.statistics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.MuscleRole;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseMuscle;
import com.gymio.exercise.ExerciseMuscleRepository;
import com.gymio.muscle.Muscle;
import com.gymio.muscle.MuscleTranslationRepository;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSession;
import com.gymio.user.User;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class StatisticsServiceTest {

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private SetRepository setRepository;

    @Mock
    private ExerciseMuscleRepository exerciseMuscleRepository;

    @Mock
    private MuscleTranslationRepository muscleTranslationRepository;

    private StatisticsService service;

    @BeforeEach
    void setUp() {
        service = new StatisticsService(
                sessionExerciseRepository, setRepository, exerciseMuscleRepository, muscleTranslationRepository);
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
    void getMuscleStatistics_appliesPrimarySecondaryWeighting() {
        UUID userId = UUID.randomUUID();
        WorkoutSession session = new WorkoutSession();
        setId(session, UUID.randomUUID());
        session.setUser(new User());

        Exercise benchPress = new Exercise();
        setId(benchPress, UUID.randomUUID());

        SessionExercise sessionExercise = new SessionExercise();
        setId(sessionExercise, UUID.randomUUID());
        sessionExercise.setSession(session);
        sessionExercise.setExercise(benchPress);

        Set set = new Set();
        set.setRepetitions(10);
        set.setEstimatedTotalLoadKg(new BigDecimal("50"));

        Muscle chest = new Muscle();
        chest.setCode("CHEST");
        Muscle triceps = new Muscle();
        triceps.setCode("TRICEPS");

        ExerciseMuscle primary = new ExerciseMuscle();
        primary.setMuscle(chest);
        primary.setRole(MuscleRole.PRIMARY);
        ExerciseMuscle secondary = new ExerciseMuscle();
        secondary.setMuscle(triceps);
        secondary.setRole(MuscleRole.SECONDARY);

        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of(sessionExercise));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId())).thenReturn(List.of(set));
        when(exerciseMuscleRepository.findByExerciseId(benchPress.getId())).thenReturn(List.of(primary, secondary));
        when(muscleTranslationRepository.findByLocale("fr-FR")).thenReturn(List.of());

        var stats = service.getMuscleStatistics(userId);

        // volume = 10 reps * 50kg = 500 ; CHEST (PRIMARY, weight 1.0) = 500 ; TRICEPS (SECONDARY, weight 0.5) = 250
        assertThat(stats)
                .filteredOn(s -> s.muscleCode().equals("CHEST"))
                .first()
                .satisfies(s -> assertThat(s.weightedVolumeKg()).isEqualTo(new BigDecimal("500")));
        assertThat(stats)
                .filteredOn(s -> s.muscleCode().equals("TRICEPS"))
                .first()
                .satisfies(s -> assertThat(s.weightedVolumeKg()).isEqualTo(new BigDecimal("250.0")));
    }

    @Test
    void getMuscleStatistics_excludesPlannedButUnperformedExercise() {
        UUID userId = UUID.randomUUID();
        WorkoutSession session = new WorkoutSession();
        setId(session, UUID.randomUUID());
        session.setUser(new User());

        Exercise exercise = new Exercise();
        setId(exercise, UUID.randomUUID());

        SessionExercise sessionExercise = new SessionExercise();
        setId(sessionExercise, UUID.randomUUID());
        sessionExercise.setSession(session);
        sessionExercise.setExercise(exercise);

        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of(sessionExercise));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId())).thenReturn(List.of());
        when(muscleTranslationRepository.findByLocale("fr-FR")).thenReturn(List.of());

        var stats = service.getMuscleStatistics(userId);

        assertThat(stats).isEmpty();
    }
}
