package com.gymio.beta;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.MuscleRole;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseMuscle;
import com.gymio.exercise.ExerciseMuscleRepository;
import com.gymio.muscle.Muscle;
import com.gymio.performance.EpleyOneRepMaxEstimator;
import com.gymio.performance.OneRepMaxEstimator;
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
class InterExerciseEstimationServiceTest {

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private SetRepository setRepository;

    @Mock
    private ExerciseMuscleRepository exerciseMuscleRepository;

    @Mock
    private BetaAccessGuard betaAccessGuard;

    private final OneRepMaxEstimator oneRepMaxEstimator = new EpleyOneRepMaxEstimator();

    private InterExerciseEstimationService service;

    @BeforeEach
    void setUp() {
        service = new InterExerciseEstimationService(
                sessionExerciseRepository, setRepository, exerciseMuscleRepository, oneRepMaxEstimator, betaAccessGuard);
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

    private SessionExercise slotFor(UUID userId, UUID exerciseId) {
        User user = new User();
        setId(user, userId);
        WorkoutSession session = new WorkoutSession();
        setId(session, UUID.randomUUID());
        session.setUser(user);

        Exercise exercise = new Exercise();
        setId(exercise, exerciseId);

        SessionExercise slot = new SessionExercise();
        setId(slot, UUID.randomUUID());
        slot.setSession(session);
        slot.setExercise(exercise);
        return slot;
    }

    private Set setOf(int reps, BigDecimal load) {
        Set set = new Set();
        set.setRepetitions(reps);
        set.setExternalLoadKg(load);
        set.setEstimatedTotalLoadKg(load);
        return set;
    }

    private ExerciseMuscle muscleTarget(String code) {
        Muscle muscle = new Muscle();
        muscle.setCode(code);
        ExerciseMuscle target = new ExerciseMuscle();
        target.setMuscle(muscle);
        target.setRole(MuscleRole.PRIMARY);
        return target;
    }

    @Test
    void estimate_insufficientWhenUserHasNoOtherExercises() {
        UUID userId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of());

        var response = service.estimate(userId, targetId);

        assertThat(response.sufficientData()).isFalse();
        assertThat(response.sourceExerciseCount()).isZero();
    }

    @Test
    void estimate_ignoresSourceExerciseSharingNoMuscleWithTarget() {
        UUID userId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        UUID sourceId = UUID.randomUUID();

        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of(slotFor(userId, sourceId)));
        when(exerciseMuscleRepository.findByExerciseId(targetId)).thenReturn(List.of(muscleTarget("CHEST")));
        when(exerciseMuscleRepository.findByExerciseId(sourceId)).thenReturn(List.of(muscleTarget("QUADRICEPS")));

        var response = service.estimate(userId, targetId);

        assertThat(response.sufficientData()).isFalse();
    }

    @Test
    void estimate_computesRatioBasedEstimateFromOtherUsersWhoDidBoth() {
        UUID userId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        UUID sourceId = UUID.randomUUID();

        SessionExercise userSourceSlot = slotFor(userId, sourceId);
        when(sessionExerciseRepository.findBySession_UserId(userId)).thenReturn(List.of(userSourceSlot));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(userSourceSlot.getId()))
                .thenReturn(List.of(setOf(1, new BigDecimal("100")))); // user's source 1RM = 100

        when(exerciseMuscleRepository.findByExerciseId(targetId)).thenReturn(List.of(muscleTarget("BACK")));
        when(exerciseMuscleRepository.findByExerciseId(sourceId)).thenReturn(List.of(muscleTarget("BACK")));

        List<SessionExercise> sourceSlots = new java.util.ArrayList<>(List.of(userSourceSlot));
        List<SessionExercise> targetSlots = new java.util.ArrayList<>();
        for (int i = 0; i < 3; i++) {
            UUID otherUserId = UUID.randomUUID();
            SessionExercise otherSource = slotFor(otherUserId, sourceId);
            SessionExercise otherTarget = slotFor(otherUserId, targetId);
            sourceSlots.add(otherSource);
            targetSlots.add(otherTarget);
            when(setRepository.findBySessionExerciseIdOrderByOrderIndex(otherSource.getId()))
                    .thenReturn(List.of(setOf(1, new BigDecimal("100")))); // other's source 1RM = 100
            when(setRepository.findBySessionExerciseIdOrderByOrderIndex(otherTarget.getId()))
                    .thenReturn(List.of(setOf(1, new BigDecimal("50")))); // other's target 1RM = 50 -> ratio 0.5
        }

        when(sessionExerciseRepository.findByExercise_Id(sourceId)).thenReturn(sourceSlots);
        when(sessionExerciseRepository.findByExercise_Id(targetId)).thenReturn(targetSlots);

        var response = service.estimate(userId, targetId);

        assertThat(response.sufficientData()).isTrue();
        assertThat(response.sourceExerciseCount()).isEqualTo(1);
        // user's source 1RM (100) * average ratio (0.5) = 50
        assertThat(response.estimatedOneRepMaxKg()).isEqualByComparingTo(new BigDecimal("50.00"));
    }
}
