package com.gymio.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.Equipment;
import com.gymio.common.enums.MeasurementProfile;
import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseMeasurementProfile;
import com.gymio.exercise.ExerciseMeasurementProfileRepository;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.user.BodyMeasurement;
import com.gymio.user.BodyMeasurementRepository;
import com.gymio.user.User;
import com.gymio.workout.Workout;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class SetServiceTest {

    @Mock
    private SetRepository setRepository;

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private ExerciseMeasurementProfileRepository exerciseMeasurementProfileRepository;

    @Mock
    private BodyMeasurementRepository bodyMeasurementRepository;

    private SetService setService;

    @BeforeEach
    void setUp() {
        setService =
                new SetService(setRepository, sessionExerciseRepository, exerciseMeasurementProfileRepository, bodyMeasurementRepository);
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

    private SessionExercise buildInProgressSessionExercise(UUID userId, UUID exerciseId) {
        User user = new User();
        setId(user, userId);
        Workout workout = new Workout();
        WorkoutSession session = new WorkoutSession();
        session.setUser(user);
        session.setWorkout(workout);
        session.setStatus(SessionStatus.IN_PROGRESS);

        Exercise exercise = new Exercise();
        setId(exercise, exerciseId);

        SessionExercise sessionExercise = new SessionExercise();
        setId(sessionExercise, UUID.randomUUID());
        sessionExercise.setSession(session);
        sessionExercise.setExercise(exercise);
        return sessionExercise;
    }

    private ExerciseMeasurementProfile profile(MeasurementProfile p) {
        ExerciseMeasurementProfile emp = new ExerciseMeasurementProfile();
        emp.setProfile(p);
        return emp;
    }

    @Test
    void create_bodyweightReps_capturesBodyWeightAndZeroExternalLoad() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId))
                .thenReturn(List.of(profile(MeasurementProfile.BODYWEIGHT_REPS), profile(MeasurementProfile.WEIGHTED_REPS)));
        BodyMeasurement measurement = new BodyMeasurement();
        measurement.setWeightKg(new BigDecimal("70"));
        when(bodyMeasurementRepository.findFirstByUserIdOrderByMeasuredAtDesc(userId)).thenReturn(Optional.of(measurement));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId())).thenReturn(List.of());
        when(setRepository.save(any(Set.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = setService.create(userId, sessionExercise.getId(), new CreateSetRequest(10, null, null, null));

        assertThat(response.repetitions()).isEqualTo(10);
        assertThat(response.externalLoadKg()).isEqualTo(BigDecimal.ZERO);
        assertThat(response.bodyWeightAtSetKg()).isEqualTo(new BigDecimal("70"));
        assertThat(response.estimatedTotalLoadKg()).isEqualTo(new BigDecimal("70"));
    }

    @Test
    void create_weightedRepsOnNonBodyweightExercise_leavesBodyWeightNull() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId))
                .thenReturn(List.of(profile(MeasurementProfile.WEIGHTED_REPS)));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId())).thenReturn(List.of());
        when(setRepository.save(any(Set.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response =
                setService.create(userId, sessionExercise.getId(), new CreateSetRequest(8, null, new BigDecimal("50"), null));

        assertThat(response.bodyWeightAtSetKg()).isNull();
        assertThat(response.estimatedTotalLoadKg()).isEqualTo(new BigDecimal("50"));
    }

    @Test
    void create_rejectsBothRepsAndDuration() {
        UUID userId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, UUID.randomUUID());
        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));

        assertThatThrownBy(() -> setService.create(userId, sessionExercise.getId(), new CreateSetRequest(10, 30, null, null)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo("set.invalid-combination"));
    }

    @Test
    void create_rejectsProfileNotAllowedByExercise() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);
        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId)).thenReturn(List.of(profile(MeasurementProfile.TIME)));

        assertThatThrownBy(() -> setService.create(userId, sessionExercise.getId(), new CreateSetRequest(10, null, null, null)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(
                        ex -> assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo("set.profile-not-allowed"));
    }

    @Test
    void create_rejectsWhenSessionNotInProgress() {
        UUID userId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, UUID.randomUUID());
        sessionExercise.getSession().setStatus(SessionStatus.COMPLETED);
        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));

        assertThatThrownBy(() -> setService.create(userId, sessionExercise.getId(), new CreateSetRequest(10, null, null, null)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo("session.not-in-progress"));
    }

    @Test
    void create_deniedForNonOwner() {
        UUID ownerUserId = UUID.randomUUID();
        UUID requestingUserId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(ownerUserId, UUID.randomUUID());
        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));

        assertThatThrownBy(() ->
                        setService.create(requestingUserId, sessionExercise.getId(), new CreateSetRequest(10, null, null, null)))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void update_recalculatesTotalLoadWithoutTouchingBodyWeight() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);

        Set existingSet = new Set();
        setId(existingSet, UUID.randomUUID());
        existingSet.setSessionExercise(sessionExercise);
        existingSet.setRepetitions(10);
        existingSet.setExternalLoadKg(BigDecimal.ZERO);
        existingSet.setBodyWeightAtSetKg(new BigDecimal("70"));
        existingSet.setEstimatedTotalLoadKg(new BigDecimal("70"));

        when(setRepository.findById(existingSet.getId())).thenReturn(Optional.of(existingSet));
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId))
                .thenReturn(List.of(profile(MeasurementProfile.BODYWEIGHT_REPS), profile(MeasurementProfile.WEIGHTED_REPS)));
        when(setRepository.save(any(Set.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response =
                setService.update(userId, existingSet.getId(), new CreateSetRequest(12, null, new BigDecimal("10"), null));

        assertThat(response.repetitions()).isEqualTo(12);
        assertThat(response.bodyWeightAtSetKg()).isEqualTo(new BigDecimal("70"));
        assertThat(response.estimatedTotalLoadKg()).isEqualTo(new BigDecimal("80"));
    }

    @Test
    void delete_removesSet() {
        UUID userId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, UUID.randomUUID());
        Set existingSet = new Set();
        setId(existingSet, UUID.randomUUID());
        existingSet.setSessionExercise(sessionExercise);

        when(setRepository.findById(existingSet.getId())).thenReturn(Optional.of(existingSet));

        setService.delete(userId, existingSet.getId());
    }

    // --- KAN-60 : séries saisies hors ligne puis synchronisées ---

    @Test
    void createOrReplay_knownClientRequestId_returnsExistingSetEvenIfSessionCompleted() {
        UUID userId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, UUID.randomUUID());
        sessionExercise.getSession().setStatus(SessionStatus.COMPLETED);
        UUID clientRequestId = UUID.randomUUID();
        Set existingSet = new Set();
        setId(existingSet, UUID.randomUUID());
        existingSet.setSessionExercise(sessionExercise);
        existingSet.setRepetitions(10);
        existingSet.setPerformedAt(Instant.parse("2026-10-19T10:00:00Z"));
        existingSet.setClientRequestId(clientRequestId);

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));
        when(setRepository.findBySessionExerciseIdAndClientRequestId(sessionExercise.getId(), clientRequestId))
                .thenReturn(Optional.of(existingSet));

        SetCreationResult result = setService.createOrReplay(
                userId, sessionExercise.getId(), new CreateSetRequest(10, null, null, null, clientRequestId, null));

        assertThat(result.created()).isFalse();
        assertThat(result.set().id()).isEqualTo(existingSet.getId());
        verify(setRepository, never()).save(any(Set.class));
    }

    @Test
    void createOrReplay_newClientRequestId_storesItWithClientPerformedAt() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);
        Instant startedAt = Instant.now().minus(Duration.ofHours(1));
        sessionExercise.getSession().setStartedAt(startedAt);
        Instant performedAt = startedAt.plus(Duration.ofMinutes(20));
        UUID clientRequestId = UUID.randomUUID();

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));
        when(setRepository.findBySessionExerciseIdAndClientRequestId(sessionExercise.getId(), clientRequestId))
                .thenReturn(Optional.empty());
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId))
                .thenReturn(List.of(profile(MeasurementProfile.WEIGHTED_REPS)));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId())).thenReturn(List.of());
        when(setRepository.save(any(Set.class))).thenAnswer(invocation -> invocation.getArgument(0));

        SetCreationResult result = setService.createOrReplay(
                userId,
                sessionExercise.getId(),
                new CreateSetRequest(8, null, new BigDecimal("40"), null, clientRequestId, performedAt));

        assertThat(result.created()).isTrue();
        assertThat(result.set().performedAt()).isEqualTo(performedAt);
        ArgumentCaptor<Set> saved = ArgumentCaptor.forClass(Set.class);
        verify(setRepository).save(saved.capture());
        assertThat(saved.getValue().getClientRequestId()).isEqualTo(clientRequestId);
    }

    @Test
    void create_performedAtSlightlyBeforeSessionStart_isClampedToStart() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);
        Instant startedAt = Instant.now().minus(Duration.ofMinutes(30));
        sessionExercise.getSession().setStartedAt(startedAt);

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId))
                .thenReturn(List.of(profile(MeasurementProfile.WEIGHTED_REPS)));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId())).thenReturn(List.of());
        when(setRepository.save(any(Set.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = setService.create(
                userId,
                sessionExercise.getId(),
                new CreateSetRequest(8, null, new BigDecimal("40"), null, null, startedAt.minus(Duration.ofMinutes(2))));

        assertThat(response.performedAt()).isEqualTo(startedAt);
    }

    @Test
    void create_rejectsPerformedAtFarInTheFuture() {
        UUID userId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, UUID.randomUUID());
        sessionExercise.getSession().setStartedAt(Instant.now().minus(Duration.ofMinutes(30)));

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));

        assertThatThrownBy(() -> setService.create(
                        userId,
                        sessionExercise.getId(),
                        new CreateSetRequest(8, null, null, null, null, Instant.now().plus(Duration.ofHours(1)))))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("errorCode")
                .isEqualTo("set.performed-at-in-future");
    }

    @Test
    void create_rejectsPerformedAtLongBeforeSessionStart() {
        UUID userId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, UUID.randomUUID());
        Instant startedAt = Instant.now().minus(Duration.ofMinutes(30));
        sessionExercise.getSession().setStartedAt(startedAt);

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));

        assertThatThrownBy(() -> setService.create(
                        userId,
                        sessionExercise.getId(),
                        new CreateSetRequest(8, null, null, null, null, startedAt.minus(Duration.ofHours(2)))))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("errorCode")
                .isEqualTo("set.performed-at-before-session");
    }

    // --- KAN-49 : matériel de la série ---

    @Test
    void create_withEquipment_storesEquipmentAndCount() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId))
                .thenReturn(List.of(profile(MeasurementProfile.WEIGHTED_REPS)));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId())).thenReturn(List.of());
        when(setRepository.save(any(Set.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = setService.create(
                userId,
                sessionExercise.getId(),
                new CreateSetRequest(10, null, new BigDecimal("20"), null, null, null, Equipment.DUMBBELL, 2));

        assertThat(response.equipment()).isEqualTo(Equipment.DUMBBELL);
        assertThat(response.equipmentCount()).isEqualTo(2);
        // Le matériel ne change aucun calcul en V1 : la charge reste celle saisie.
        assertThat(response.estimatedTotalLoadKg()).isEqualTo(new BigDecimal("20"));
    }

    @Test
    void create_withoutEquipment_leavesBothFieldsNull() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId))
                .thenReturn(List.of(profile(MeasurementProfile.WEIGHTED_REPS)));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId())).thenReturn(List.of());
        when(setRepository.save(any(Set.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response =
                setService.create(userId, sessionExercise.getId(), new CreateSetRequest(8, null, new BigDecimal("50"), null));

        assertThat(response.equipment()).isNull();
        assertThat(response.equipmentCount()).isNull();
    }

    @Test
    void create_equipmentWithoutCount_keepsCountNull() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId))
                .thenReturn(List.of(profile(MeasurementProfile.WEIGHTED_REPS)));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId())).thenReturn(List.of());
        when(setRepository.save(any(Set.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = setService.create(
                userId,
                sessionExercise.getId(),
                new CreateSetRequest(8, null, new BigDecimal("60"), null, null, null, Equipment.BARBELL, null));

        assertThat(response.equipment()).isEqualTo(Equipment.BARBELL);
        assertThat(response.equipmentCount()).isNull();
    }

    @Test
    void create_rejectsEquipmentCountWithoutEquipment() {
        UUID userId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, UUID.randomUUID());

        when(sessionExerciseRepository.findById(sessionExercise.getId())).thenReturn(Optional.of(sessionExercise));

        assertThatThrownBy(() -> setService.create(
                        userId,
                        sessionExercise.getId(),
                        new CreateSetRequest(8, null, new BigDecimal("20"), null, null, null, null, 2)))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("errorCode")
                .isEqualTo("set.equipment-count-without-equipment");
        verify(setRepository, never()).save(any(Set.class));
    }

    @Test
    void update_replacesEquipment() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, exerciseId);

        Set existingSet = new Set();
        setId(existingSet, UUID.randomUUID());
        existingSet.setSessionExercise(sessionExercise);
        existingSet.setRepetitions(10);
        existingSet.setExternalLoadKg(new BigDecimal("20"));
        existingSet.setEstimatedTotalLoadKg(new BigDecimal("20"));
        existingSet.setEquipment(Equipment.DUMBBELL);
        existingSet.setEquipmentCount(1);

        when(setRepository.findById(existingSet.getId())).thenReturn(Optional.of(existingSet));
        when(exerciseMeasurementProfileRepository.findByExerciseId(exerciseId))
                .thenReturn(List.of(profile(MeasurementProfile.WEIGHTED_REPS)));
        when(setRepository.save(any(Set.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = setService.update(
                userId,
                existingSet.getId(),
                new CreateSetRequest(10, null, new BigDecimal("20"), null, null, null, Equipment.DUMBBELL, 2));

        assertThat(response.equipment()).isEqualTo(Equipment.DUMBBELL);
        assertThat(response.equipmentCount()).isEqualTo(2);
    }

    @Test
    void update_rejectsEquipmentCountWithoutEquipment() {
        UUID userId = UUID.randomUUID();
        SessionExercise sessionExercise = buildInProgressSessionExercise(userId, UUID.randomUUID());
        Set existingSet = new Set();
        setId(existingSet, UUID.randomUUID());
        existingSet.setSessionExercise(sessionExercise);

        when(setRepository.findById(existingSet.getId())).thenReturn(Optional.of(existingSet));

        assertThatThrownBy(() -> setService.update(
                        userId, existingSet.getId(), new CreateSetRequest(8, null, null, null, null, null, null, 1)))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("errorCode")
                .isEqualTo("set.equipment-count-without-equipment");
        verify(setRepository, never()).save(any(Set.class));
    }
}
