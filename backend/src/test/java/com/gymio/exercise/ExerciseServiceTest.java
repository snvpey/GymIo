package com.gymio.exercise;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.MeasurementProfile;
import com.gymio.common.enums.MuscleRole;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.exercise.dto.CreateExerciseRequest;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.exercise.dto.MuscleTargetRequest;
import com.gymio.muscle.Muscle;
import com.gymio.muscle.MuscleRepository;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ExerciseServiceTest {

    @Mock
    private ExerciseRepository exerciseRepository;

    @Mock
    private ExerciseTranslationRepository exerciseTranslationRepository;

    @Mock
    private ExerciseMeasurementProfileRepository exerciseMeasurementProfileRepository;

    @Mock
    private ExerciseMuscleRepository exerciseMuscleRepository;

    @Mock
    private MuscleRepository muscleRepository;

    @Mock
    private UserRepository userRepository;

    private ExerciseService exerciseService;

    @BeforeEach
    void setUp() {
        exerciseService = new ExerciseService(
                exerciseRepository,
                exerciseTranslationRepository,
                exerciseMeasurementProfileRepository,
                exerciseMuscleRepository,
                muscleRepository,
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
    void createCustomExercise_rejectsUnknownMuscleCode() {
        UUID userId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.of(new User()));
        when(muscleRepository.findByCode("GHOST_MUSCLE")).thenReturn(Optional.empty());

        var request = new CreateExerciseRequest(
                "Custom",
                null,
                null,
                null,
                Set.of(MeasurementProfile.TIME),
                List.of(new MuscleTargetRequest("GHOST_MUSCLE", MuscleRole.PRIMARY)),
                null,
                null);

        assertThatThrownBy(() -> exerciseService.createCustomExercise(userId, request))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex ->
                        assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo("exercise.unknown-muscle-code"));
    }

    @Test
    void createCustomExercise_savesExerciseWithTranslationProfilesAndMuscles() {
        UUID userId = UUID.randomUUID();
        User owner = new User();
        setId(owner, userId);
        Muscle chest = new Muscle();
        chest.setCode("CHEST");

        when(userRepository.findById(userId)).thenReturn(Optional.of(owner));
        when(muscleRepository.findByCode("CHEST")).thenReturn(Optional.of(chest));
        when(exerciseRepository.save(any(Exercise.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(exerciseRepository.findById(any())).thenAnswer(invocation -> {
            Exercise saved = new Exercise();
            saved.setCode("CUSTOM_ABC12345");
            saved.setSystemExercise(false);
            saved.setOwnerUser(owner);
            return Optional.of(saved);
        });
        when(exerciseTranslationRepository.findByExerciseIdAndLocale(any(), any())).thenReturn(Optional.empty());
        when(exerciseMeasurementProfileRepository.findByExerciseId(any())).thenReturn(List.of());
        when(exerciseMuscleRepository.findByExerciseId(any())).thenReturn(List.of());

        var request = new CreateExerciseRequest(
                "Mon Exercice",
                "Description perso",
                "PUSH",
                null,
                Set.of(MeasurementProfile.WEIGHTED_REPS),
                List.of(new MuscleTargetRequest("CHEST", MuscleRole.PRIMARY)),
                null,
                null);

        ExerciseDetailResponse response = exerciseService.createCustomExercise(userId, request);

        assertThat(response.systemExercise()).isFalse();
    }

    @Test
    void getDetail_hidesAnotherUsersCustomExercise() {
        UUID requestingUserId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();

        User owner = new User();
        Exercise exercise = new Exercise();
        exercise.setSystemExercise(false);
        exercise.setOwnerUser(owner);

        when(exerciseRepository.findById(exerciseId)).thenReturn(Optional.of(exercise));

        assertThatThrownBy(() -> exerciseService.getDetail(requestingUserId, exerciseId))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void getDetail_exposesSystemExerciseToAnyUser() {
        UUID requestingUserId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();

        Exercise exercise = new Exercise();
        exercise.setSystemExercise(true);
        exercise.setCode("BENCH_PRESS");

        when(exerciseRepository.findById(exerciseId)).thenReturn(Optional.of(exercise));
        when(exerciseTranslationRepository.findByExerciseIdAndLocale(exerciseId, "fr-FR")).thenReturn(Optional.empty());
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId)).thenReturn(List.of());
        when(exerciseMuscleRepository.findByExerciseId(exerciseId)).thenReturn(List.of());

        ExerciseDetailResponse response = exerciseService.getDetail(requestingUserId, exerciseId);

        assertThat(response.code()).isEqualTo("BENCH_PRESS");
    }
}
