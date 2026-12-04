package com.gymio.recommendation;

import com.gymio.common.enums.VarietyPreference;
import com.gymio.constraint.PhysicalConstraintService;
import com.gymio.exercise.ExerciseService;
import com.gymio.exercise.dto.ExerciseSummaryResponse;
import com.gymio.exercise.dto.MuscleTargetResponse;
import com.gymio.recommendation.dto.ProposedExerciseResponse;
import com.gymio.recommendation.dto.ProposedSessionResponse;
import com.gymio.recommendation.dto.WorkoutBuilderRequest;
import com.gymio.recommendation.dto.WorkoutBuilderResponse;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.SetRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkoutBuilderService {

    private static final int MIN_EXERCISES_PER_SESSION = 3;
    private static final int MAX_EXERCISES_PER_SESSION = 8;
    private static final int MINUTES_PER_EXERCISE = 10;
    private static final int RECENCY_WINDOW_DAYS = 14;
    static final int MAX_ALTERNATIVES = 40;

    private final ExerciseService exerciseService;
    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final PhysicalConstraintService physicalConstraintService;

    /**
     * The generator is a fixed set of rules (RulesEngine): no AI model ranks or picks the
     * exercises. The optional Ollama reordering that used to sit here was removed (it was never
     * enabled in production).
     */
    public WorkoutBuilderService(
            ExerciseService exerciseService,
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            PhysicalConstraintService physicalConstraintService) {
        this.exerciseService = exerciseService;
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.physicalConstraintService = physicalConstraintService;
    }

    @Transactional(readOnly = true)
    public WorkoutBuilderResponse generate(UUID userId, WorkoutBuilderRequest request) {
        Map<UUID, RulesEngine.Candidate> candidatesById = new LinkedHashMap<>();
        for (String muscleCode : request.targetMuscleCodes()) {
            for (ExerciseSummaryResponse exercise :
                    exerciseService.search(userId, muscleCode, null, null, Pageable.unpaged()).getContent()) {
                candidatesById.computeIfAbsent(exercise.id(), id -> new RulesEngine.Candidate(
                        exercise.id(),
                        exercise.code(),
                        exercise.name(),
                        exercise.movementType(),
                        exercise.muscles().stream()
                                .collect(Collectors.toMap(MuscleTargetResponse::muscleCode, MuscleTargetResponse::role))));
            }
        }

        RulesEngine.ConstraintFilterResult constraintFilter = RulesEngine.excludeIncompatibleWithConstraints(
                List.copyOf(candidatesById.values()), physicalConstraintService.activeBodyAreas(userId));
        List<RulesEngine.Candidate> candidates = constraintFilter.compatible();
        Set<UUID> recentlyPerformedExerciseIds = findRecentlyPerformedExerciseIds(userId);
        List<ProposedExerciseResponse> ranked =
                RulesEngine.rankCandidates(candidates, request.targetMuscleCodes(), recentlyPerformedExerciseIds);
        List<String> warnings = new ArrayList<>(constraintFilter.warnings());
        warnings.addAll(RulesEngine.findMusclesWithoutCandidates(candidates, request.targetMuscleCodes()));
        warnings.addAll(RulesEngine.checkMuscleFrequencyWarnings(request.sessionsPerWeek(), request.targetMuscleCodes()));

        int exercisesPerSession = clamp(
                Math.round(request.averageSessionDurationMinutes() / (float) MINUTES_PER_EXERCISE),
                MIN_EXERCISES_PER_SESSION,
                MAX_EXERCISES_PER_SESSION);

        List<ProposedSessionResponse> sessions = new ArrayList<>();
        for (int sessionIndex = 0; sessionIndex < request.sessionsPerWeek(); sessionIndex++) {
            sessions.add(new ProposedSessionResponse(
                    sessionIndex,
                    buildSession(
                            ranked,
                            exercisesPerSession,
                            sessionIndex,
                            request.varietyPreference(),
                            request.variationSeedOrZero())));
        }

        return new WorkoutBuilderResponse(
                sessions, warnings, List.copyOf(ranked.subList(0, Math.min(MAX_ALTERNATIVES, ranked.size()))));
    }

    /**
     * Prend {@code exercisesPerSession} exercices consécutifs dans la liste classée (circulaire).
     * Variété HIGH : chaque jour commence plus loin. Graine de variation (régénérer) : tout le
     * programme est décalé d'un bloc de plus par incrément, donc une nouvelle génération propose
     * d'autres exercices dès que le catalogue en a assez.
     */
    static List<ProposedExerciseResponse> buildSession(
            List<ProposedExerciseResponse> ranked,
            int exercisesPerSession,
            int sessionIndex,
            VarietyPreference varietyPreference,
            int variationSeed) {
        if (ranked.isEmpty()) {
            return List.of();
        }

        int dayShift = varietyPreference == VarietyPreference.HIGH ? sessionIndex * exercisesPerSession : 0;
        int seedShift = variationSeed * exercisesPerSession;
        int offset = Math.floorMod(dayShift + seedShift, ranked.size());

        List<ProposedExerciseResponse> session = new ArrayList<>();
        for (int i = 0; i < Math.min(exercisesPerSession, ranked.size()); i++) {
            session.add(ranked.get((offset + i) % ranked.size()));
        }
        return session;
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    /** Exercises with at least one recorded {@code Set} (not just planned) in the last {@value #RECENCY_WINDOW_DAYS} days. */
    private Set<UUID> findRecentlyPerformedExerciseIds(UUID userId) {
        List<SessionExercise> slots = sessionExerciseRepository.findBySession_UserId(userId);
        Instant cutoff = Instant.now().minus(RECENCY_WINDOW_DAYS, ChronoUnit.DAYS);

        List<SessionExercise> recentSlots = slots.stream()
                .filter(slot -> slot.getSession().getStartedAt() != null
                        && !slot.getSession().getStartedAt().isBefore(cutoff))
                .toList();
        if (recentSlots.isEmpty()) {
            return Set.of();
        }

        Set<UUID> slotIdsWithSets = setRepository
                .findBySessionExerciseIdIn(recentSlots.stream().map(SessionExercise::getId).toList())
                .stream()
                .map(set -> set.getSessionExercise().getId())
                .collect(Collectors.toSet());

        Set<UUID> performedExerciseIds = new LinkedHashSet<>();
        for (SessionExercise slot : recentSlots) {
            if (slotIdsWithSets.contains(slot.getId())) {
                performedExerciseIds.add(slot.getExercise().getId());
            }
        }
        return performedExerciseIds;
    }
}
