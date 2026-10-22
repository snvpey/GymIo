package com.gymio.ai.dataset;

import com.fasterxml.jackson.core.JsonProcessingException;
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
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Builds the AI training dataset (Besoin section 44) as a separate store: operational data is
 * read, then copied in a pseudonymized, minimized form into {@code ai_training_samples}. Nothing
 * here ever writes to operational tables, and nothing operational ever reads the dataset.
 *
 * <p>Rules enforced here:
 *
 * <ul>
 *   <li>collection only when {@code gymio.ai-dataset.enabled} is true, a pseudonymization secret
 *       is configured, and the user has granted the {@code AI_TRAINING} consent;
 *   <li>no direct identifier is copied: no user id, session id, workout name, free-text notes,
 *       body weight, exact timestamps, or code of a user-created exercise;
 *   <li>revoking the consent or deleting the account purges every sample of that user.
 * </ul>
 */
@Service
public class TrainingDatasetService {

    static final String SAMPLE_TYPE_COMPLETED_SESSION = "COMPLETED_SESSION";
    static final int FORMAT_VERSION = 1;
    static final String CUSTOM_EXERCISE_CODE = "CUSTOM";

    private static final Logger log = LoggerFactory.getLogger(TrainingDatasetService.class);

    private final AiDatasetProperties properties;
    private final TrainingSampleRepository trainingSampleRepository;
    private final ConsentRepository consentRepository;
    private final WorkoutSessionRepository workoutSessionRepository;
    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    @Autowired
    public TrainingDatasetService(
            AiDatasetProperties properties,
            TrainingSampleRepository trainingSampleRepository,
            ConsentRepository consentRepository,
            WorkoutSessionRepository workoutSessionRepository,
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            ObjectMapper objectMapper) {
        this(
                properties,
                trainingSampleRepository,
                consentRepository,
                workoutSessionRepository,
                sessionExerciseRepository,
                setRepository,
                objectMapper,
                Clock.systemUTC());
    }

    TrainingDatasetService(
            AiDatasetProperties properties,
            TrainingSampleRepository trainingSampleRepository,
            ConsentRepository consentRepository,
            WorkoutSessionRepository workoutSessionRepository,
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            ObjectMapper objectMapper,
            Clock clock) {
        this.properties = properties;
        this.trainingSampleRepository = trainingSampleRepository;
        this.consentRepository = consentRepository;
        this.workoutSessionRepository = workoutSessionRepository;
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    /**
     * Copies a completed session into the dataset if, and only if, every rule above allows it.
     *
     * <p>REQUIRES_NEW: called from an AFTER_COMMIT listener, where joining the already committed
     * session transaction would silently drop the insert.
     *
     * @return true when a sample was written
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean collectCompletedSession(UUID userId, UUID sessionId) {
        if (!properties.collectionActive() || !hasTrainingConsent(userId)) {
            return false;
        }
        Optional<WorkoutSession> session = workoutSessionRepository.findByIdAndUserId(sessionId, userId);
        if (session.isEmpty() || session.get().getStatus() != SessionStatus.COMPLETED) {
            return false;
        }

        TrainingSample sample = new TrainingSample();
        sample.setContributorKey(ContributorKeys.of(userId, properties.pseudonymizationSecret()));
        sample.setSampleType(SAMPLE_TYPE_COMPLETED_SESSION);
        sample.setFormatVersion(FORMAT_VERSION);
        sample.setPayload(toJson(buildSessionPayload(session.get())));
        sample.setCollectedOn(LocalDate.now(clock));
        trainingSampleRepository.save(sample);
        return true;
    }

    /**
     * Removes every sample contributed by this user. Runs even when collection is disabled, so a
     * withdrawal is honoured after the feature has been switched off.
     *
     * @return number of deleted samples
     */
    @Transactional
    public int purgeContributor(UUID userId) {
        if (!properties.hasSecret()) {
            log.warn("AI dataset purge skipped: no pseudonymization secret configured");
            return 0;
        }
        return trainingSampleRepository.deleteByContributorKey(
                ContributorKeys.of(userId, properties.pseudonymizationSecret()));
    }

    private boolean hasTrainingConsent(UUID userId) {
        return consentRepository
                .findByUserIdAndConsentType(userId, AiTrainingConsent.CONSENT_TYPE)
                .map(Consent::isGranted)
                .orElse(false);
    }

    private Map<String, Object> buildSessionPayload(WorkoutSession session) {
        List<SessionExercise> sessionExercises = sessionExerciseRepository.findBySessionIdOrderByOrderIndex(session.getId());
        List<UUID> sessionExerciseIds = sessionExercises.stream().map(SessionExercise::getId).toList();
        Map<UUID, List<Set>> setsBySessionExercise = sessionExerciseIds.isEmpty()
                ? Map.of()
                : setRepository.findBySessionExerciseIdIn(sessionExerciseIds).stream()
                        .collect(Collectors.groupingBy(s -> s.getSessionExercise().getId()));

        List<Map<String, Object>> exercises = new ArrayList<>();
        for (SessionExercise sessionExercise : sessionExercises) {
            List<Map<String, Object>> sets = setsBySessionExercise.getOrDefault(sessionExercise.getId(), List.of()).stream()
                    .sorted(Comparator.comparingInt(Set::getOrderIndex))
                    .map(TrainingDatasetService::setPayload)
                    .toList();
            Map<String, Object> exercise = new LinkedHashMap<>();
            exercise.put("exerciseCode", anonymizedExerciseCode(sessionExercise.getExercise()));
            exercise.put("orderIndex", sessionExercise.getOrderIndex());
            exercise.put("plannedRestSeconds", sessionExercise.getPlannedRestSeconds());
            exercise.put("sets", sets);
            exercises.add(exercise);
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("durationMinutes", durationMinutes(session));
        payload.put("exercises", exercises);
        return payload;
    }

    private static Map<String, Object> setPayload(Set set) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("orderIndex", set.getOrderIndex());
        payload.put("repetitions", set.getRepetitions());
        payload.put("durationSeconds", set.getDurationSeconds());
        payload.put("externalLoadKg", set.getExternalLoadKg());
        return payload;
    }

    /** Catalog codes are generic; a user-created exercise code could carry personal text. */
    private static String anonymizedExerciseCode(Exercise exercise) {
        return exercise.isSystemExercise() ? exercise.getCode() : CUSTOM_EXERCISE_CODE;
    }

    private static Long durationMinutes(WorkoutSession session) {
        if (session.getStartedAt() == null || session.getEndedAt() == null) {
            return null;
        }
        return Duration.between(session.getStartedAt(), session.getEndedAt()).toMinutes();
    }

    private String toJson(Map<String, Object> payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Unable to serialize AI training sample", e);
        }
    }
}
