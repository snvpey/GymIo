package com.gymio.workout;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.MuscleRole;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseMuscle;
import com.gymio.exercise.ExerciseMuscleRepository;
import com.gymio.exercise.ExerciseService;
import com.gymio.exercise.ExerciseTranslationRepository;
import com.gymio.muscle.Muscle;
import com.gymio.muscle.MuscleTranslation;
import com.gymio.muscle.MuscleTranslationRepository;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
import com.gymio.workout.dto.WorkoutSummaryResponse;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

@ExtendWith(MockitoExtension.class)
class WorkoutServiceTest {

    @Mock
    private WorkoutRepository workoutRepository;

    @Mock
    private WorkoutExerciseRepository workoutExerciseRepository;

    @Mock
    private ExerciseService exerciseService;

    @Mock
    private ExerciseTranslationRepository exerciseTranslationRepository;

    @Mock
    private ExerciseMuscleRepository exerciseMuscleRepository;

    @Mock
    private MuscleTranslationRepository muscleTranslationRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private WorkoutSessionRepository workoutSessionRepository;

    private WorkoutService workoutService;

    @BeforeEach
    void setUp() {
        workoutService = new WorkoutService(
                workoutRepository,
                workoutExerciseRepository,
                exerciseService,
                exerciseTranslationRepository,
                exerciseMuscleRepository,
                muscleTranslationRepository,
                userRepository,
                workoutSessionRepository);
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
    void create_savesWorkoutWithVisibleExercises() {
        UUID userId = UUID.randomUUID();
        User owner = new User();
        setId(owner, userId);

        Exercise exercise = new Exercise();
        setId(exercise, UUID.randomUUID());
        exercise.setCode("BENCH_PRESS");

        when(userRepository.findById(userId)).thenReturn(Optional.of(owner));
        when(exerciseService.getVisibleExercise(userId, exercise.getId())).thenReturn(exercise);
        when(workoutRepository.save(any(Workout.class))).thenAnswer(invocation -> {
            Workout w = invocation.getArgument(0);
            setId(w, UUID.randomUUID());
            return w;
        });
        when(exerciseTranslationRepository.findByLocale("fr-FR")).thenReturn(List.of());
        when(exerciseMuscleRepository.findByExerciseIdIn(any())).thenReturn(List.of());
        when(workoutExerciseRepository.findByWorkoutIdOrderByOrderIndex(any())).thenReturn(List.of());

        var request = new CreateOrUpdateWorkoutRequest(
                "Push day", null, 45, List.of(new WorkoutExerciseRequest(exercise.getId(), 90, 4, 10, null, null)));

        WorkoutDetailResponse response = workoutService.create(userId, request);

        assertThat(response.name()).isEqualTo("Push day");
    }

    @Test
    void create_rejectsExerciseNotVisibleToUser() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.of(new User()));
        when(exerciseService.getVisibleExercise(userId, exerciseId))
                .thenThrow(new ResourceNotFoundException("Exercise not found"));

        var request = new CreateOrUpdateWorkoutRequest(
                "Push day", null, null, List.of(new WorkoutExerciseRequest(exerciseId, null, null, null, null, null)));

        assertThatThrownBy(() -> workoutService.create(userId, request)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void getDetail_deniedForNonOwner() {
        UUID userId = UUID.randomUUID();
        UUID workoutId = UUID.randomUUID();
        when(workoutRepository.findByIdAndOwnerUserId(workoutId, userId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> workoutService.getDetail(userId, workoutId)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void getDetail_derivesTargetedMuscleCodesFromPrimaryRoleOnly() {
        UUID userId = UUID.randomUUID();
        Workout workout = new Workout();
        setId(workout, UUID.randomUUID());
        workout.setName("Leg day");

        Exercise squat = new Exercise();
        setId(squat, UUID.randomUUID());
        squat.setCode("SQUAT");

        WorkoutExercise workoutExercise = new WorkoutExercise();
        workoutExercise.setWorkout(workout);
        workoutExercise.setExercise(squat);
        workoutExercise.setOrderIndex(0);

        Muscle quadriceps = new Muscle();
        quadriceps.setCode("QUADRICEPS");
        Muscle glutes = new Muscle();
        glutes.setCode("GLUTES");

        ExerciseMuscle primary = new ExerciseMuscle();
        primary.setExercise(squat);
        primary.setMuscle(quadriceps);
        primary.setRole(MuscleRole.PRIMARY);
        ExerciseMuscle secondary = new ExerciseMuscle();
        secondary.setExercise(squat);
        secondary.setMuscle(glutes);
        secondary.setRole(MuscleRole.SECONDARY);

        when(workoutRepository.findByIdAndOwnerUserId(workout.getId(), userId)).thenReturn(Optional.of(workout));
        when(workoutExerciseRepository.findByWorkoutIdOrderByOrderIndex(workout.getId())).thenReturn(List.of(workoutExercise));
        when(exerciseTranslationRepository.findByLocale("fr-FR")).thenReturn(List.of());
        when(exerciseMuscleRepository.findByExerciseIdIn(any())).thenReturn(List.of(primary, secondary));

        WorkoutDetailResponse response = workoutService.getDetail(userId, workout.getId());

        assertThat(response.targetedMuscleCodes()).containsExactly("QUADRICEPS");
    }

    @Test
    void list_translatesTargetedPrimaryMuscleCodesToDisplayNames() {
        UUID userId = UUID.randomUUID();
        Workout workout = new Workout();
        setId(workout, UUID.randomUUID());
        workout.setName("Leg day");

        Exercise squat = new Exercise();
        setId(squat, UUID.randomUUID());
        squat.setCode("SQUAT");

        WorkoutExercise workoutExercise = new WorkoutExercise();
        workoutExercise.setWorkout(workout);
        workoutExercise.setExercise(squat);
        workoutExercise.setOrderIndex(0);

        Muscle quadriceps = new Muscle();
        quadriceps.setCode("QUADRICEPS");
        Muscle glutes = new Muscle();
        glutes.setCode("GLUTES");

        ExerciseMuscle primary = new ExerciseMuscle();
        primary.setExercise(squat);
        primary.setMuscle(quadriceps);
        primary.setRole(MuscleRole.PRIMARY);
        ExerciseMuscle secondary = new ExerciseMuscle();
        secondary.setExercise(squat);
        secondary.setMuscle(glutes);
        secondary.setRole(MuscleRole.SECONDARY);

        MuscleTranslation quadricepsTranslation = new MuscleTranslation();
        quadricepsTranslation.setMuscle(quadriceps);
        quadricepsTranslation.setName("Quadriceps");

        Page<Workout> page = new PageImpl<>(List.of(workout));
        when(workoutRepository.findByOwnerUserId(userId, PageRequest.of(0, 20))).thenReturn(page);
        when(muscleTranslationRepository.findByLocale("fr-FR")).thenReturn(List.of(quadricepsTranslation));
        when(workoutExerciseRepository.findByWorkoutIdOrderByOrderIndex(workout.getId())).thenReturn(List.of(workoutExercise));
        when(exerciseMuscleRepository.findByExerciseIdIn(any())).thenReturn(List.of(primary, secondary));

        Page<WorkoutSummaryResponse> response = workoutService.list(userId, PageRequest.of(0, 20));

        assertThat(response.getContent()).hasSize(1);
        assertThat(response.getContent().get(0).targetedMuscleNames()).containsExactly("Quadriceps");
        assertThat(response.getContent().get(0).exerciseCount()).isEqualTo(1);
    }
}
