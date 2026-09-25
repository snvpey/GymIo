package com.gymio.workout;

import com.gymio.common.enums.MuscleRole;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseMuscleRepository;
import com.gymio.exercise.ExerciseService;
import com.gymio.exercise.ExerciseTranslationRepository;
import com.gymio.muscle.MuscleTranslationRepository;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
import com.gymio.workout.dto.WorkoutExerciseResponse;
import com.gymio.workout.dto.WorkoutSummaryResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkoutService {

    private static final String LOCALE = "fr-FR";

    private final WorkoutRepository workoutRepository;
    private final WorkoutExerciseRepository workoutExerciseRepository;
    private final ExerciseService exerciseService;
    private final ExerciseTranslationRepository exerciseTranslationRepository;
    private final ExerciseMuscleRepository exerciseMuscleRepository;
    private final MuscleTranslationRepository muscleTranslationRepository;
    private final UserRepository userRepository;
    private final WorkoutSessionRepository workoutSessionRepository;

    public WorkoutService(
            WorkoutRepository workoutRepository,
            WorkoutExerciseRepository workoutExerciseRepository,
            ExerciseService exerciseService,
            ExerciseTranslationRepository exerciseTranslationRepository,
            ExerciseMuscleRepository exerciseMuscleRepository,
            MuscleTranslationRepository muscleTranslationRepository,
            UserRepository userRepository,
            WorkoutSessionRepository workoutSessionRepository) {
        this.workoutRepository = workoutRepository;
        this.workoutExerciseRepository = workoutExerciseRepository;
        this.exerciseService = exerciseService;
        this.exerciseTranslationRepository = exerciseTranslationRepository;
        this.exerciseMuscleRepository = exerciseMuscleRepository;
        this.muscleTranslationRepository = muscleTranslationRepository;
        this.userRepository = userRepository;
        this.workoutSessionRepository = workoutSessionRepository;
    }

    @Transactional(readOnly = true)
    public Page<WorkoutSummaryResponse> list(UUID userId, Pageable pageable) {
        Map<String, String> muscleNames = muscleTranslationRepository.findByLocale(LOCALE).stream()
                .collect(Collectors.toMap(t -> t.getMuscle().getCode(), t -> t.getName(), (a, b) -> a));

        return workoutRepository.findByOwnerUserId(userId, pageable).map(workout -> toSummary(workout, muscleNames));
    }

    /**
     * Same "primary-role muscles across the workout's exercises" derivation as {@link #toDetail},
     * translated to display names (Besoin.txt: i18n via business codes, never raw codes in the UI).
     */
    private WorkoutSummaryResponse toSummary(Workout workout, Map<String, String> muscleNames) {
        List<WorkoutExercise> workoutExercises = workoutExerciseRepository.findByWorkoutIdOrderByOrderIndex(workout.getId());
        List<UUID> exerciseIds = workoutExercises.stream().map(we -> we.getExercise().getId()).toList();

        List<String> targetedMuscleNames = exerciseMuscleRepository.findByExerciseIdIn(exerciseIds).stream()
                .filter(em -> em.getRole() == MuscleRole.PRIMARY)
                .map(em -> em.getMuscle().getCode())
                .distinct()
                .map(code -> muscleNames.getOrDefault(code, code))
                .toList();

        return new WorkoutSummaryResponse(
                workout.getId(),
                workout.getName(),
                workout.getDescription(),
                workout.getEstimatedDurationMinutes(),
                workoutExercises.size(),
                targetedMuscleNames,
                workout.getUpdatedAt());
    }

    @Transactional(readOnly = true)
    public WorkoutDetailResponse getDetail(UUID userId, UUID workoutId) {
        return toDetail(requireOwnedWorkout(userId, workoutId));
    }

    @Transactional
    public WorkoutDetailResponse create(UUID userId, CreateOrUpdateWorkoutRequest request) {
        User owner = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Workout workout = new Workout();
        workout.setOwnerUser(owner);
        applyRequest(workout, request);
        workout = workoutRepository.save(workout);

        saveExercises(userId, workout, request.exercises());

        return toDetail(workout);
    }

    @Transactional
    public WorkoutDetailResponse update(UUID userId, UUID workoutId, CreateOrUpdateWorkoutRequest request) {
        Workout workout = requireOwnedWorkout(userId, workoutId);
        applyRequest(workout, request);
        workout = workoutRepository.save(workout);

        workoutExerciseRepository.deleteByWorkoutId(workout.getId());
        saveExercises(userId, workout, request.exercises());

        return toDetail(workout);
    }

    @Transactional
    public void delete(UUID userId, UUID workoutId) {
        Workout workout = requireOwnedWorkout(userId, workoutId);
        if (workoutSessionRepository.existsByWorkoutId(workout.getId())) {
            throw new BusinessRuleException(
                    "workout.has-sessions", "Cannot delete a workout that has logged sessions");
        }
        workoutExerciseRepository.deleteByWorkoutId(workout.getId());
        workoutRepository.delete(workout);
    }

    private void applyRequest(Workout workout, CreateOrUpdateWorkoutRequest request) {
        workout.setName(request.name());
        workout.setDescription(request.description());
        workout.setEstimatedDurationMinutes(request.estimatedDurationMinutes());
    }

    private void saveExercises(UUID userId, Workout workout, List<WorkoutExerciseRequest> requests) {
        int orderIndex = 0;
        for (WorkoutExerciseRequest exerciseRequest : requests) {
            Exercise exercise = exerciseService.getVisibleExercise(userId, exerciseRequest.exerciseId());

            WorkoutExercise workoutExercise = new WorkoutExercise();
            workoutExercise.setWorkout(workout);
            workoutExercise.setExercise(exercise);
            workoutExercise.setOrderIndex(orderIndex++);
            workoutExercise.setRestSeconds(exerciseRequest.restSeconds());
            workoutExercise.setTargetSets(exerciseRequest.targetSets());
            workoutExercise.setTargetReps(exerciseRequest.targetReps());
            workoutExercise.setTargetLoadKg(exerciseRequest.targetLoadKg());
            workoutExercise.setTargetDurationSeconds(exerciseRequest.targetDurationSeconds());
            workoutExerciseRepository.save(workoutExercise);
        }
    }

    private Workout requireOwnedWorkout(UUID userId, UUID workoutId) {
        return workoutRepository
                .findByIdAndOwnerUserId(workoutId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Workout not found"));
    }

    private WorkoutDetailResponse toDetail(Workout workout) {
        List<WorkoutExercise> workoutExercises = workoutExerciseRepository.findByWorkoutIdOrderByOrderIndex(workout.getId());
        List<UUID> exerciseIds = workoutExercises.stream().map(we -> we.getExercise().getId()).toList();

        Map<UUID, String> namesById = exerciseTranslationRepository.findByLocale(LOCALE).stream()
                .filter(t -> exerciseIds.contains(t.getExercise().getId()))
                .collect(Collectors.toMap(t -> t.getExercise().getId(), t -> t.getName()));

        List<WorkoutExerciseResponse> exercises = workoutExercises.stream()
                .map(we -> new WorkoutExerciseResponse(
                        we.getExercise().getId(),
                        we.getExercise().getCode(),
                        namesById.getOrDefault(we.getExercise().getId(), we.getExercise().getCode()),
                        we.getOrderIndex(),
                        we.getRestSeconds(),
                        we.getTargetSets(),
                        we.getTargetReps(),
                        we.getTargetLoadKg(),
                        we.getTargetDurationSeconds()))
                .toList();

        List<String> targetedMuscleCodes = exerciseMuscleRepository.findByExerciseIdIn(exerciseIds).stream()
                .filter(em -> em.getRole() == MuscleRole.PRIMARY)
                .map(em -> em.getMuscle().getCode())
                .distinct()
                .toList();

        return new WorkoutDetailResponse(
                workout.getId(),
                workout.getName(),
                workout.getDescription(),
                workout.getEstimatedDurationMinutes(),
                exercises,
                targetedMuscleCodes,
                workout.getCreatedAt(),
                workout.getUpdatedAt());
    }
}
