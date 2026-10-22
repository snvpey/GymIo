package com.gymio.session;

import com.gymio.common.enums.MeasurementProfile;
import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.exercise.ExerciseMeasurementProfileRepository;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SetResponse;
import com.gymio.user.BodyMeasurementRepository;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SetService {

    /**
     * Décalage d'horloge toléré entre le téléphone et le serveur pour un {@code performedAt}
     * fourni par l'app (KAN-60). Au-delà, la valeur est rejetée ; en deçà, elle est ramenée dans
     * l'intervalle [début de séance, maintenant].
     */
    static final Duration CLIENT_CLOCK_TOLERANCE = Duration.ofMinutes(5);

    private final SetRepository setRepository;
    private final SessionExerciseRepository sessionExerciseRepository;
    private final ExerciseMeasurementProfileRepository exerciseMeasurementProfileRepository;
    private final BodyMeasurementRepository bodyMeasurementRepository;

    public SetService(
            SetRepository setRepository,
            SessionExerciseRepository sessionExerciseRepository,
            ExerciseMeasurementProfileRepository exerciseMeasurementProfileRepository,
            BodyMeasurementRepository bodyMeasurementRepository) {
        this.setRepository = setRepository;
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.exerciseMeasurementProfileRepository = exerciseMeasurementProfileRepository;
        this.bodyMeasurementRepository = bodyMeasurementRepository;
    }

    @Transactional
    public SetResponse create(UUID userId, UUID sessionExerciseId, CreateSetRequest request) {
        return createOrReplay(userId, sessionExerciseId, request).set();
    }

    /**
     * Crée une série, ou renvoie celle déjà créée si {@code request.clientRequestId()} a déjà été
     * reçu pour cet exercice de séance (rejeu de la file hors ligne après une réponse perdue).
     * Le rejeu est vérifié avant le statut de la séance : une série déjà enregistrée reste
     * renvoyée même si la séance a été terminée entre-temps.
     */
    @Transactional
    public SetCreationResult createOrReplay(UUID userId, UUID sessionExerciseId, CreateSetRequest request) {
        SessionExercise sessionExercise = requireOwnedSessionExercise(userId, sessionExerciseId);

        if (request.clientRequestId() != null) {
            Optional<com.gymio.session.Set> existing =
                    setRepository.findBySessionExerciseIdAndClientRequestId(sessionExerciseId, request.clientRequestId());
            if (existing.isPresent()) {
                return new SetCreationResult(SetResponse.from(existing.get()), false);
            }
        }

        WorkoutSession session = sessionExercise.getSession();
        requireInProgress(session);
        requireConsistentEquipment(request);
        Instant performedAt = resolvePerformedAt(request.performedAt(), session);

        Set<MeasurementProfile> allowedProfiles = exerciseMeasurementProfileRepository
                .findByExerciseId(sessionExercise.getExercise().getId())
                .stream()
                .map(com.gymio.exercise.ExerciseMeasurementProfile::getProfile)
                .collect(Collectors.toSet());
        // A blank set - no reps, no duration, no load ("une série sans rep ni temps ni poids") -
        // is now a valid, deliberate "logged but empty" entry that counts for zero, rather than a
        // rejected request: the user can confirm a set they didn't actually perform values for
        // (or cleared out to redo) without the checkmark refusing it. inferProfile still enforces
        // "exactly one of reps/duration" for every NON-blank submission.
        MeasurementProfile profile = isBlank(request) ? null : inferProfile(request, allowedProfiles);

        boolean bodyweightCapable = allowedProfiles.contains(MeasurementProfile.BODYWEIGHT_REPS);
        BigDecimal bodyWeightAtSet = bodyweightCapable
                ? bodyMeasurementRepository
                        .findFirstByUserIdOrderByMeasuredAtDesc(userId)
                        .map(com.gymio.user.BodyMeasurement::getWeightKg)
                        .orElse(null)
                : null;

        BigDecimal externalLoad = profile == MeasurementProfile.TIME
                ? null
                : (request.externalLoadKg() != null ? request.externalLoadKg() : BigDecimal.ZERO);

        BigDecimal estimatedTotalLoad = profile == MeasurementProfile.TIME
                ? null
                : (bodyWeightAtSet != null ? bodyWeightAtSet : BigDecimal.ZERO).add(externalLoad);

        int nextOrderIndex = setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExerciseId).size();

        com.gymio.session.Set set = new com.gymio.session.Set();
        set.setSessionExercise(sessionExercise);
        set.setOrderIndex(nextOrderIndex);
        set.setPerformedAt(performedAt);
        set.setRepetitions(request.repetitions());
        set.setDurationSeconds(request.durationSeconds());
        set.setExternalLoadKg(externalLoad);
        set.setBodyWeightAtSetKg(bodyWeightAtSet);
        set.setEstimatedTotalLoadKg(estimatedTotalLoad);
        set.setNotes(request.notes());
        set.setEquipment(request.equipment());
        set.setEquipmentCount(request.equipmentCount());
        set.setClientRequestId(request.clientRequestId());

        return new SetCreationResult(SetResponse.from(setRepository.save(set)), true);
    }

    /**
     * Instant de réalisation d'une nouvelle série. Sans valeur fournie : maintenant (saisie en
     * ligne). Avec une valeur fournie (série saisie hors ligne puis synchronisée) : elle doit se
     * situer entre le début de la séance et maintenant, à {@link #CLIENT_CLOCK_TOLERANCE} près ;
     * un léger dépassement dû à l'horloge du téléphone est ramené à la borne.
     */
    private Instant resolvePerformedAt(Instant requested, WorkoutSession session) {
        Instant now = Instant.now();
        if (requested == null) {
            return now;
        }
        if (requested.isAfter(now.plus(CLIENT_CLOCK_TOLERANCE))) {
            throw new BusinessRuleException("set.performed-at-in-future", "performedAt is in the future");
        }
        Instant startedAt = session.getStartedAt();
        if (startedAt != null && requested.isBefore(startedAt.minus(CLIENT_CLOCK_TOLERANCE))) {
            throw new BusinessRuleException(
                    "set.performed-at-before-session", "performedAt is before the session started");
        }
        Instant bounded = requested.isAfter(now) ? now : requested;
        if (startedAt != null && bounded.isBefore(startedAt)) {
            bounded = startedAt;
        }
        return bounded;
    }

    @Transactional
    public SetResponse update(UUID userId, UUID setId, CreateSetRequest request) {
        com.gymio.session.Set set = requireOwnedSet(userId, setId);
        SessionExercise sessionExercise = set.getSessionExercise();
        requireInProgress(sessionExercise.getSession());
        requireConsistentEquipment(request);

        Set<MeasurementProfile> allowedProfiles = exerciseMeasurementProfileRepository
                .findByExerciseId(sessionExercise.getExercise().getId())
                .stream()
                .map(com.gymio.exercise.ExerciseMeasurementProfile::getProfile)
                .collect(Collectors.toSet());
        // Same blank-set allowance as create() - re-validating a set the user cleared back to
        // nothing should not fail just because it is now empty.
        MeasurementProfile profile = isBlank(request) ? null : inferProfile(request, allowedProfiles);

        BigDecimal externalLoad =
                profile == MeasurementProfile.TIME ? null : (request.externalLoadKg() != null ? request.externalLoadKg() : BigDecimal.ZERO);
        BigDecimal bodyWeightAtSet = set.getBodyWeightAtSetKg();
        BigDecimal estimatedTotalLoad = profile == MeasurementProfile.TIME
                ? null
                : (bodyWeightAtSet != null ? bodyWeightAtSet : BigDecimal.ZERO).add(externalLoad);

        set.setRepetitions(request.repetitions());
        set.setDurationSeconds(request.durationSeconds());
        set.setExternalLoadKg(externalLoad);
        set.setEstimatedTotalLoadKg(estimatedTotalLoad);
        set.setNotes(request.notes());
        set.setEquipment(request.equipment());
        set.setEquipmentCount(request.equipmentCount());

        return SetResponse.from(setRepository.save(set));
    }

    @Transactional
    public void delete(UUID userId, UUID setId) {
        com.gymio.session.Set set = requireOwnedSet(userId, setId);
        requireInProgress(set.getSessionExercise().getSession());
        setRepository.delete(set);
    }

    /**
     * Matériel (KAN-49, BESOIN.md section 20) : les deux champs sont optionnels, mais un nombre
     * d'unités n'a pas de sens sans le matériel auquel il se rapporte. Pas de valeur par défaut :
     * un matériel sans nombre reste "nombre non renseigné". Le positif est vérifié par
     * {@code @Positive} sur le DTO (et par la contrainte en base).
     */
    private void requireConsistentEquipment(CreateSetRequest request) {
        if (request.equipmentCount() != null && request.equipment() == null) {
            throw new BusinessRuleException(
                    "set.equipment-count-without-equipment", "equipmentCount requires equipment");
        }
    }

    /** No reps, no duration and no (positive) load entered at all - a deliberately empty/zero set. */
    private boolean isBlank(CreateSetRequest request) {
        return request.repetitions() == null
                && request.durationSeconds() == null
                && (request.externalLoadKg() == null || request.externalLoadKg().signum() == 0);
    }

    private MeasurementProfile inferProfile(CreateSetRequest request, Set<MeasurementProfile> allowedProfiles) {
        boolean hasReps = request.repetitions() != null;
        boolean hasDuration = request.durationSeconds() != null;
        boolean hasLoad = request.externalLoadKg() != null && request.externalLoadKg().signum() > 0;

        if (hasReps == hasDuration) {
            throw new BusinessRuleException(
                    "set.invalid-combination", "Provide exactly one of repetitions or durationSeconds");
        }

        MeasurementProfile inferred = hasReps
                ? (hasLoad ? MeasurementProfile.WEIGHTED_REPS : MeasurementProfile.BODYWEIGHT_REPS)
                : (hasLoad ? MeasurementProfile.WEIGHTED_TIME : MeasurementProfile.TIME);

        if (!allowedProfiles.contains(inferred)) {
            throw new BusinessRuleException(
                    "set.profile-not-allowed", "This exercise does not allow the " + inferred + " measurement profile");
        }
        return inferred;
    }

    private SessionExercise requireOwnedSessionExercise(UUID userId, UUID sessionExerciseId) {
        SessionExercise sessionExercise = sessionExerciseRepository
                .findById(sessionExerciseId)
                .orElseThrow(() -> new ResourceNotFoundException("Session exercise not found"));
        if (!userId.equals(sessionExercise.getSession().getUser().getId())) {
            throw new ResourceNotFoundException("Session exercise not found");
        }
        return sessionExercise;
    }

    private com.gymio.session.Set requireOwnedSet(UUID userId, UUID setId) {
        com.gymio.session.Set set =
                setRepository.findById(setId).orElseThrow(() -> new ResourceNotFoundException("Set not found"));
        if (!userId.equals(set.getSessionExercise().getSession().getUser().getId())) {
            throw new ResourceNotFoundException("Set not found");
        }
        return set;
    }

    private void requireInProgress(WorkoutSession session) {
        if (session.getStatus() != SessionStatus.IN_PROGRESS) {
            throw new BusinessRuleException("session.not-in-progress", "Session is not in progress");
        }
    }
}
