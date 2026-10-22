package com.gymio.ai.dataset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymio.common.enums.SessionStatus;
import com.gymio.exercise.Exercise;
import com.gymio.privacy.Consent;
import com.gymio.privacy.ConsentRepository;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSession;
import com.gymio.session.WorkoutSessionRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class TrainingDatasetServiceTest {

    private static final String SECRET = "test-dataset-secret";
    private static final Instant STARTED_AT = Instant.parse("2026-10-20T18:00:00Z");
    private static final Instant ENDED_AT = Instant.parse("2026-10-20T19:05:30Z");

    @Mock
    private TrainingSampleRepository trainingSampleRepository;

    @Mock
    private ConsentRepository consentRepository;

    @Mock
    private WorkoutSessionRepository workoutSessionRepository;

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private SetRepository setRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Clock clock = Clock.fixed(ENDED_AT, ZoneOffset.UTC);

    private TrainingDatasetService service(boolean enabled, String secret) {
        return new TrainingDatasetService(
                new AiDatasetProperties(enabled, secret),
                trainingSampleRepository,
                consentRepository,
                workoutSessionRepository,
                sessionExerciseRepository,
                setRepository,
                objectMapper,
                clock);
    }

    @Test
    void collect_doesNothingWhenDisabled() {
        boolean collected = service(false, SECRET).collectCompletedSession(UUID.randomUUID(), UUID.randomUUID());

        assertThat(collected).isFalse();
        verifyNoInteractions(trainingSampleRepository, consentRepository, workoutSessionRepository);
    }

    @Test
    void collect_doesNothingWithoutSecretEvenWhenEnabled() {
        boolean collected = service(true, " ").collectCompletedSession(UUID.randomUUID(), UUID.randomUUID());

        assertThat(collected).isFalse();
        verifyNoInteractions(trainingSampleRepository, consentRepository, workoutSessionRepository);
    }

    @Test
    void collect_doesNothingWithoutConsent() {
        UUID userId = UUID.randomUUID();
        when(consentRepository.findByUserIdAndConsentType(userId, AiTrainingConsent.CONSENT_TYPE))
                .thenReturn(Optional.empty());

        boolean collected = service(true, SECRET).collectCompletedSession(userId, UUID.randomUUID());

        assertThat(collected).isFalse();
        verifyNoInteractions(trainingSampleRepository, workoutSessionRepository);
    }

    @Test
    void collect_doesNothingWhenConsentWasRevoked() {
        UUID userId = UUID.randomUUID();
        when(consentRepository.findByUserIdAndConsentType(userId, AiTrainingConsent.CONSENT_TYPE))
                .thenReturn(Optional.of(consent(false)));

        boolean collected = service(true, SECRET).collectCompletedSession(userId, UUID.randomUUID());

        assertThat(collected).isFalse();
        verifyNoInteractions(trainingSampleRepository, workoutSessionRepository);
    }

    @Test
    void collect_ignoresSessionThatIsNotCompleted() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        grantConsent(userId);
        WorkoutSession session = session(sessionId, SessionStatus.CANCELLED);
        when(workoutSessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));

        boolean collected = service(true, SECRET).collectCompletedSession(userId, sessionId);

        assertThat(collected).isFalse();
        verify(trainingSampleRepository, never()).save(any());
    }

    @Test
    void collect_writesPseudonymizedMinimizedSampleWithConsent() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        grantConsent(userId);
        WorkoutSession session = session(sessionId, SessionStatus.COMPLETED);
        when(workoutSessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));

        SessionExercise squat = sessionExercise(session, exercise("BARBELL_SQUAT", true), 0);
        SessionExercise custom = sessionExercise(session, exercise("MY_SECRET_ROUTINE_JEAN", false), 1);
        when(sessionExerciseRepository.findBySessionIdOrderByOrderIndex(sessionId)).thenReturn(List.of(squat, custom));
        Set second = set(squat, 1, 8, new BigDecimal("100.0"));
        Set first = set(squat, 0, 10, new BigDecimal("80.0"));
        Set customSet = set(custom, 0, 12, null);
        when(setRepository.findBySessionExerciseIdIn(List.of(squat.getId(), custom.getId())))
                .thenReturn(List.of(second, first, customSet));

        boolean collected = service(true, SECRET).collectCompletedSession(userId, sessionId);

        assertThat(collected).isTrue();
        ArgumentCaptor<TrainingSample> captor = ArgumentCaptor.forClass(TrainingSample.class);
        verify(trainingSampleRepository).save(captor.capture());
        TrainingSample sample = captor.getValue();

        assertThat(sample.getContributorKey())
                .isEqualTo(ContributorKeys.of(userId, SECRET))
                .hasSize(64)
                .doesNotContain(userId.toString());
        assertThat(sample.getSampleType()).isEqualTo(TrainingDatasetService.SAMPLE_TYPE_COMPLETED_SESSION);
        assertThat(sample.getFormatVersion()).isEqualTo(TrainingDatasetService.FORMAT_VERSION);
        assertThat(sample.getCollectedOn()).isEqualTo(LocalDate.of(2026, 10, 20));

        String payload = sample.getPayload();
        assertThat(payload)
                .doesNotContain(userId.toString())
                .doesNotContain(sessionId.toString())
                .doesNotContain("MY_SECRET_ROUTINE_JEAN")
                .doesNotContain("private note")
                .doesNotContain("bodyWeight")
                .doesNotContain("2026-10-20T");

        JsonNode json = objectMapper.readTree(payload);
        assertThat(json.get("durationMinutes").asLong()).isEqualTo(65);
        assertThat(json.get("exercises")).hasSize(2);
        JsonNode squatJson = json.get("exercises").get(0);
        assertThat(squatJson.get("exerciseCode").asText()).isEqualTo("BARBELL_SQUAT");
        assertThat(squatJson.get("sets").get(0).get("repetitions").asInt()).isEqualTo(10);
        assertThat(squatJson.get("sets").get(1).get("externalLoadKg").decimalValue())
                .isEqualByComparingTo("100.0");
        assertThat(json.get("exercises").get(1).get("exerciseCode").asText())
                .isEqualTo(TrainingDatasetService.CUSTOM_EXERCISE_CODE);
    }

    @Test
    void purge_deletesSamplesOfThatContributorOnly() {
        UUID userId = UUID.randomUUID();
        when(trainingSampleRepository.deleteByContributorKey(ContributorKeys.of(userId, SECRET))).thenReturn(3);

        int deleted = service(false, SECRET).purgeContributor(userId);

        assertThat(deleted).isEqualTo(3);
        assertThat(ContributorKeys.of(userId, SECRET)).isNotEqualTo(ContributorKeys.of(UUID.randomUUID(), SECRET));
    }

    @Test
    void purge_isSkippedWithoutSecret() {
        int deleted = service(true, "").purgeContributor(UUID.randomUUID());

        assertThat(deleted).isZero();
        verify(trainingSampleRepository, never()).deleteByContributorKey(anyString());
    }

    @Test
    void contributorKey_dependsOnSecret() {
        UUID userId = UUID.randomUUID();

        assertThat(ContributorKeys.of(userId, SECRET)).isEqualTo(ContributorKeys.of(userId, SECRET));
        assertThat(ContributorKeys.of(userId, SECRET)).isNotEqualTo(ContributorKeys.of(userId, "other-secret"));
    }

    private void grantConsent(UUID userId) {
        when(consentRepository.findByUserIdAndConsentType(userId, AiTrainingConsent.CONSENT_TYPE))
                .thenReturn(Optional.of(consent(true)));
    }

    private static Consent consent(boolean granted) {
        Consent consent = new Consent();
        consent.setConsentType(AiTrainingConsent.CONSENT_TYPE);
        consent.setGranted(granted);
        return consent;
    }

    private static WorkoutSession session(UUID id, SessionStatus status) {
        WorkoutSession session = new WorkoutSession();
        setId(session, id);
        session.setStatus(status);
        session.setStartedAt(STARTED_AT);
        session.setEndedAt(ENDED_AT);
        return session;
    }

    private static Exercise exercise(String code, boolean system) {
        Exercise exercise = new Exercise();
        setId(exercise, UUID.randomUUID());
        exercise.setCode(code);
        exercise.setSystemExercise(system);
        return exercise;
    }

    private static SessionExercise sessionExercise(WorkoutSession session, Exercise exercise, int orderIndex) {
        SessionExercise sessionExercise = new SessionExercise();
        setId(sessionExercise, UUID.randomUUID());
        sessionExercise.setSession(session);
        sessionExercise.setExercise(exercise);
        sessionExercise.setOrderIndex(orderIndex);
        return sessionExercise;
    }

    private static Set set(SessionExercise sessionExercise, int orderIndex, int repetitions, BigDecimal load) {
        Set set = new Set();
        setId(set, UUID.randomUUID());
        set.setSessionExercise(sessionExercise);
        set.setOrderIndex(orderIndex);
        set.setPerformedAt(STARTED_AT.plusSeconds(60L * (orderIndex + 1)));
        set.setRepetitions(repetitions);
        set.setExternalLoadKg(load);
        set.setBodyWeightAtSetKg(new BigDecimal("82.5"));
        set.setNotes("private note");
        return set;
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
}
