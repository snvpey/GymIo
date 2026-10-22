package com.gymio.recommendation;

import com.gymio.common.enums.MuscleRole;
import com.gymio.constraint.BodyArea;
import com.gymio.recommendation.dto.ProposedExerciseResponse;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Deterministic exercise filtering/scoring for the Workout Builder (Besoin.txt
 * section 39: "Le Rules Engine doit être déterministe et testable"). No AI,
 * no randomness — same input always produces the same ranking.
 *
 * <p>Section 39 lists: muscles, niveau, durée, équipement, historique,
 * performances, contraintes, exercices disponibles, fréquence, autres règles
 * métier. Covered here: muscles (scoring), durée (exercise count per session,
 * in {@code WorkoutBuilderService}), historique (recency deprioritization),
 * fréquence (per-muscle weekly frequency warning), contraintes (KAN-76: exercises
 * working a muscle loaded by a body area the user flagged, with consent, are
 * excluded before scoring, see {@link BodyArea}). Not covered, by design:
 * niveau/équipement — {@code Exercise} has no such fields yet, nothing to
 * filter on without inventing data.
 */
final class RulesEngine {

    private static final int MAX_RECOMMENDED_SESSIONS_PER_WEEK_PER_MUSCLE = 4;

    private RulesEngine() {}

    record Candidate(UUID exerciseId, String code, String name, String movementType, Map<String, MuscleRole> rolesByMuscleCode) {}

    record ConstraintFilterResult(List<Candidate> compatible, List<String> warnings) {}

    /**
     * Drops every candidate that works (PRIMARY or SECONDARY) a muscle loaded by one of the user's
     * constrained body areas. This is a hard filter, not a score penalty: the AI only ever sees
     * what is left. One {@code physical-constraint-filtered:<AREA>} warning per area that actually
     * removed something, so the user knows why some exercises are missing.
     */
    static ConstraintFilterResult excludeIncompatibleWithConstraints(List<Candidate> candidates, Set<BodyArea> constrainedAreas) {
        if (constrainedAreas.isEmpty()) {
            return new ConstraintFilterResult(candidates, List.of());
        }
        EnumSet<BodyArea> areasThatFiltered = EnumSet.noneOf(BodyArea.class);
        List<Candidate> compatible = new ArrayList<>();
        for (Candidate candidate : candidates) {
            boolean incompatible = false;
            for (BodyArea area : constrainedAreas) {
                if (candidate.rolesByMuscleCode().keySet().stream().anyMatch(area.loadedMuscleCodes()::contains)) {
                    areasThatFiltered.add(area);
                    incompatible = true;
                }
            }
            if (!incompatible) {
                compatible.add(candidate);
            }
        }
        List<String> warnings = areasThatFiltered.stream()
                .map(area -> "physical-constraint-filtered:" + area.name())
                .toList();
        return new ConstraintFilterResult(List.copyOf(compatible), warnings);
    }

    /**
     * Score = 2 per requested muscle matched as PRIMARY, 1 per SECONDARY. Compound exercises hitting
     * several requested muscles score higher. Within a score tier, an exercise the user actually
     * performed (has recorded {@code Set} rows) within the recency window is deprioritized — real
     * training history, not just mechanical rotation, is what should push variety.
     */
    static List<ProposedExerciseResponse> rankCandidates(
            List<Candidate> candidates, List<String> requestedMuscleCodes, Set<UUID> recentlyPerformedExerciseIds) {
        return candidates.stream()
                .map(candidate -> Map.entry(candidate, score(candidate, requestedMuscleCodes)))
                .filter(entry -> entry.getValue() > 0)
                .sorted(Comparator.<Map.Entry<Candidate, Integer>>comparingInt(Map.Entry::getValue)
                        .reversed()
                        .thenComparing(entry -> recentlyPerformedExerciseIds.contains(entry.getKey().exerciseId()))
                        .thenComparing(entry -> entry.getKey().name()))
                .map(entry -> new ProposedExerciseResponse(
                        entry.getKey().exerciseId(),
                        entry.getKey().code(),
                        entry.getKey().name(),
                        entry.getKey().movementType(),
                        entry.getValue()))
                .toList();
    }

    /** Requested muscles with zero matching candidate — surfaced as a warning instead of failing silently. */
    static List<String> findMusclesWithoutCandidates(List<Candidate> candidates, List<String> requestedMuscleCodes) {
        Set<String> covered = candidates.stream()
                .flatMap(candidate -> candidate.rolesByMuscleCode().keySet().stream())
                .collect(Collectors.toSet());
        return requestedMuscleCodes.stream()
                .filter(muscleCode -> !covered.contains(muscleCode))
                .map(muscleCode -> "no-candidates-for-muscle:" + muscleCode)
                .toList();
    }

    /**
     * Warns (does not block — the final call stays with the user) when a requested muscle would be
     * trained more than {@value #MAX_RECOMMENDED_SESSIONS_PER_WEEK_PER_MUSCLE} times/week, beyond the
     * ~48h-recovery rule of thumb for a given muscle group.
     */
    static List<String> checkMuscleFrequencyWarnings(int sessionsPerWeek, List<String> requestedMuscleCodes) {
        if (sessionsPerWeek <= MAX_RECOMMENDED_SESSIONS_PER_WEEK_PER_MUSCLE) {
            return List.of();
        }
        return requestedMuscleCodes.stream().map(muscleCode -> "high-frequency-muscle:" + muscleCode).toList();
    }

    private static int score(Candidate candidate, List<String> requestedMuscleCodes) {
        int total = 0;
        for (String muscleCode : requestedMuscleCodes) {
            MuscleRole role = candidate.rolesByMuscleCode().get(muscleCode);
            if (role == MuscleRole.PRIMARY) {
                total += 2;
            } else if (role == MuscleRole.SECONDARY) {
                total += 1;
            }
        }
        return total;
    }
}
