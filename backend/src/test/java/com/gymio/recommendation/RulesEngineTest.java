package com.gymio.recommendation;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.common.enums.MuscleRole;
import com.gymio.recommendation.dto.ProposedExerciseResponse;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RulesEngineTest {

    private static RulesEngine.Candidate candidate(String code, Map<String, MuscleRole> roles) {
        return new RulesEngine.Candidate(UUID.randomUUID(), code, code, "COMPOUND", roles);
    }

    @Test
    void rankCandidates_scoresCompoundExerciseHigherThanSingleMuscleMatch() {
        RulesEngine.Candidate compound = candidate("BENCH_PRESS", Map.of("CHEST", MuscleRole.PRIMARY, "TRICEPS", MuscleRole.SECONDARY));
        RulesEngine.Candidate isolation = candidate("TRICEPS_EXTENSION", Map.of("TRICEPS", MuscleRole.PRIMARY));

        List<ProposedExerciseResponse> ranked =
                RulesEngine.rankCandidates(List.of(isolation, compound), List.of("CHEST", "TRICEPS"), Set.of());

        assertThat(ranked).extracting(ProposedExerciseResponse::code).containsExactly("BENCH_PRESS", "TRICEPS_EXTENSION");
        assertThat(ranked.get(0).score()).isEqualTo(3);
        assertThat(ranked.get(1).score()).isEqualTo(2);
    }

    @Test
    void rankCandidates_isDeterministicWithNameAsTieBreak() {
        RulesEngine.Candidate a = candidate("B_EXERCISE", Map.of("CHEST", MuscleRole.PRIMARY));
        RulesEngine.Candidate b = candidate("A_EXERCISE", Map.of("CHEST", MuscleRole.PRIMARY));

        List<ProposedExerciseResponse> ranked = RulesEngine.rankCandidates(List.of(a, b), List.of("CHEST"), Set.of());

        assertThat(ranked).extracting(ProposedExerciseResponse::code).containsExactly("A_EXERCISE", "B_EXERCISE");
    }

    @Test
    void rankCandidates_excludesExercisesMatchingNoRequestedMuscle() {
        RulesEngine.Candidate unrelated = candidate("SQUAT", Map.of("QUADRICEPS", MuscleRole.PRIMARY));

        List<ProposedExerciseResponse> ranked = RulesEngine.rankCandidates(List.of(unrelated), List.of("CHEST"), Set.of());

        assertThat(ranked).isEmpty();
    }

    @Test
    void rankCandidates_deprioritizesRecentlyPerformedExerciseWithinSameScoreTier() {
        RulesEngine.Candidate a = candidate("A_EXERCISE", Map.of("CHEST", MuscleRole.PRIMARY));
        RulesEngine.Candidate b = candidate("B_EXERCISE", Map.of("CHEST", MuscleRole.PRIMARY));

        List<ProposedExerciseResponse> ranked =
                RulesEngine.rankCandidates(List.of(a, b), List.of("CHEST"), Set.of(a.exerciseId()));

        // Without recency, name tie-break would put A_EXERCISE first (see the test above) — recently
        // performed exercises are deprioritized ahead of the name tie-break, so B_EXERCISE comes first.
        assertThat(ranked).extracting(ProposedExerciseResponse::code).containsExactly("B_EXERCISE", "A_EXERCISE");
    }

    @Test
    void rankCandidates_recencyNeverOutranksAHigherScore() {
        RulesEngine.Candidate compound = candidate("BENCH_PRESS", Map.of("CHEST", MuscleRole.PRIMARY, "TRICEPS", MuscleRole.SECONDARY));
        RulesEngine.Candidate isolation = candidate("TRICEPS_EXTENSION", Map.of("TRICEPS", MuscleRole.PRIMARY));

        List<ProposedExerciseResponse> ranked = RulesEngine.rankCandidates(
                List.of(isolation, compound), List.of("CHEST", "TRICEPS"), Set.of(compound.exerciseId()));

        assertThat(ranked).extracting(ProposedExerciseResponse::code).containsExactly("BENCH_PRESS", "TRICEPS_EXTENSION");
    }

    @Test
    void findMusclesWithoutCandidates_warnsForMuscleWithNoMatch() {
        RulesEngine.Candidate chestExercise = candidate("BENCH_PRESS", Map.of("CHEST", MuscleRole.PRIMARY));

        List<String> warnings =
                RulesEngine.findMusclesWithoutCandidates(List.of(chestExercise), List.of("CHEST", "CALVES"));

        assertThat(warnings).containsExactly("no-candidates-for-muscle:CALVES");
    }

    @Test
    void checkMuscleFrequencyWarnings_warnsAboveFourSessionsPerWeek() {
        List<String> warnings = RulesEngine.checkMuscleFrequencyWarnings(5, List.of("CHEST", "TRICEPS"));

        assertThat(warnings).containsExactly("high-frequency-muscle:CHEST", "high-frequency-muscle:TRICEPS");
    }

    @Test
    void checkMuscleFrequencyWarnings_silentAtOrBelowFourSessionsPerWeek() {
        List<String> warnings = RulesEngine.checkMuscleFrequencyWarnings(4, List.of("CHEST"));

        assertThat(warnings).isEmpty();
    }
}
