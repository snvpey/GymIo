package com.gymio.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

import com.gymio.ai.AIRankingContext;
import com.gymio.ai.AIService;
import com.gymio.common.enums.MuscleRole;
import com.gymio.common.enums.VarietyPreference;
import com.gymio.constraint.BodyArea;
import com.gymio.constraint.PhysicalConstraintService;
import com.gymio.exercise.ExerciseService;
import com.gymio.exercise.dto.ExerciseSummaryResponse;
import com.gymio.exercise.dto.MuscleTargetResponse;
import com.gymio.recommendation.dto.ProposedExerciseResponse;
import com.gymio.recommendation.dto.WorkoutBuilderRequest;
import com.gymio.recommendation.dto.WorkoutBuilderResponse;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.SetRepository;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;

@ExtendWith(MockitoExtension.class)
class WorkoutBuilderServiceTest {

    @Mock
    private ExerciseService exerciseService;

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private SetRepository setRepository;

    @Mock
    private AIService aiService;

    @Mock
    private PhysicalConstraintService physicalConstraintService;

    private WorkoutBuilderService service;

    private UUID benchPressId;
    private UUID pushUpId;

    @BeforeEach
    void setUp() {
        service = new WorkoutBuilderService(
                exerciseService, sessionExerciseRepository, setRepository, aiService, physicalConstraintService);

        benchPressId = UUID.randomUUID();
        pushUpId = UUID.randomUUID();

        ExerciseSummaryResponse pushUp = new ExerciseSummaryResponse(
                pushUpId, "PUSH_UP", "Pompe", true, "PUSH", Set.of(),
                List.of(new MuscleTargetResponse("CHEST", MuscleRole.PRIMARY)), null, null, null);
        // Bench press also works the triceps (SECONDARY) in this fixture, so an ELBOW constraint
        // removes it while the push-up (CHEST only here) stays.
        ExerciseSummaryResponse benchPress = new ExerciseSummaryResponse(
                benchPressId, "BENCH_PRESS", "Développé couché", true, "PUSH", Set.of(),
                List.of(new MuscleTargetResponse("CHEST", MuscleRole.PRIMARY),
                        new MuscleTargetResponse("TRICEPS", MuscleRole.SECONDARY)),
                null, null, null);

        Page<ExerciseSummaryResponse> page = new PageImpl<>(List.of(benchPress, pushUp));
        lenient().when(exerciseService.search(any(), eq("CHEST"), any(), any(), any())).thenReturn(page);
        lenient().when(sessionExerciseRepository.findBySession_UserId(any())).thenReturn(List.of());
    }

    private WorkoutBuilderRequest request() {
        return new WorkoutBuilderRequest(List.of("CHEST"), 1, 30, null, VarietyPreference.LOW, null, null);
    }

    @Test
    void generate_keepsRulesEngineOrderWhenAiUnavailable() {
        when(aiService.isAvailable()).thenReturn(false);

        WorkoutBuilderResponse response = service.generate(UUID.randomUUID(), request());

        assertThat(response.sessions().get(0).exercises())
                .extracting(ProposedExerciseResponse::exerciseId)
                .containsExactly(benchPressId, pushUpId);
    }

    @Test
    void generate_appliesAiOrderWhenValidPermutation() {
        when(aiService.isAvailable()).thenReturn(true);
        when(aiService.selectPreferredOrder(any(AIRankingContext.class))).thenReturn(List.of(pushUpId, benchPressId));

        WorkoutBuilderResponse response = service.generate(UUID.randomUUID(), request());

        assertThat(response.sessions().get(0).exercises())
                .extracting(ProposedExerciseResponse::exerciseId)
                .containsExactly(pushUpId, benchPressId);
    }

    @Test
    void generate_ignoresAiResponseWithUnknownId() {
        when(aiService.isAvailable()).thenReturn(true);
        when(aiService.selectPreferredOrder(any(AIRankingContext.class))).thenReturn(List.of(pushUpId, UUID.randomUUID()));

        WorkoutBuilderResponse response = service.generate(UUID.randomUUID(), request());

        assertThat(response.sessions().get(0).exercises())
                .extracting(ProposedExerciseResponse::exerciseId)
                .containsExactly(benchPressId, pushUpId);
    }

    @Test
    void generate_ignoresAiResponseWithWrongSize() {
        when(aiService.isAvailable()).thenReturn(true);
        when(aiService.selectPreferredOrder(any(AIRankingContext.class))).thenReturn(List.of(pushUpId));

        WorkoutBuilderResponse response = service.generate(UUID.randomUUID(), request());

        assertThat(response.sessions().get(0).exercises())
                .extracting(ProposedExerciseResponse::exerciseId)
                .containsExactly(benchPressId, pushUpId);
    }

    @Test
    void generate_excludesExercisesIncompatibleWithConsentedConstraints() {
        when(aiService.isAvailable()).thenReturn(false);
        UUID userId = UUID.randomUUID();
        when(physicalConstraintService.activeBodyAreas(userId)).thenReturn(Set.of(BodyArea.ELBOW));

        WorkoutBuilderResponse response = service.generate(userId, request());

        assertThat(response.sessions().get(0).exercises())
                .extracting(ProposedExerciseResponse::exerciseId)
                .containsExactly(pushUpId);
        assertThat(response.warnings()).contains("physical-constraint-filtered:ELBOW");
    }

    @Test
    void generate_aiNeverSeesExercisesRemovedByConstraints() {
        when(aiService.isAvailable()).thenReturn(true);
        UUID userId = UUID.randomUUID();
        when(physicalConstraintService.activeBodyAreas(userId)).thenReturn(Set.of(BodyArea.ELBOW));
        when(aiService.selectPreferredOrder(any(AIRankingContext.class))).thenReturn(List.of(pushUpId, benchPressId));

        WorkoutBuilderResponse response = service.generate(userId, request());

        // AI answer is not a permutation of the filtered list, so the Rules Engine order is kept
        // and the filtered-out bench press never comes back.
        assertThat(response.sessions().get(0).exercises())
                .extracting(ProposedExerciseResponse::exerciseId)
                .containsExactly(pushUpId);
    }

    @Test
    void generate_exposesRankedCandidatesAsAlternatives() {
        when(aiService.isAvailable()).thenReturn(false);

        WorkoutBuilderResponse response = service.generate(UUID.randomUUID(), request());

        assertThat(response.alternatives())
                .extracting(ProposedExerciseResponse::exerciseId)
                .containsExactly(benchPressId, pushUpId);
    }

    @Test
    void buildSession_variationSeedShiftsTheProposal() {
        List<ProposedExerciseResponse> ranked = java.util.stream.IntStream.range(0, 10)
                .mapToObj(i -> new ProposedExerciseResponse(UUID.randomUUID(), "EX_" + i, "Ex " + i, "PUSH", 10 - i))
                .toList();

        List<ProposedExerciseResponse> base = WorkoutBuilderService.buildSession(ranked, 3, 0, VarietyPreference.LOW, 0);
        List<ProposedExerciseResponse> regenerated =
                WorkoutBuilderService.buildSession(ranked, 3, 0, VarietyPreference.LOW, 1);

        assertThat(base).extracting(ProposedExerciseResponse::code).containsExactly("EX_0", "EX_1", "EX_2");
        assertThat(regenerated).extracting(ProposedExerciseResponse::code).containsExactly("EX_3", "EX_4", "EX_5");
    }

    @Test
    void buildSession_highVarietyShiftsEachDayAndWrapsAround() {
        List<ProposedExerciseResponse> ranked = java.util.stream.IntStream.range(0, 4)
                .mapToObj(i -> new ProposedExerciseResponse(UUID.randomUUID(), "EX_" + i, "Ex " + i, "PUSH", 10 - i))
                .toList();

        List<ProposedExerciseResponse> dayTwo = WorkoutBuilderService.buildSession(ranked, 3, 1, VarietyPreference.HIGH, 0);

        assertThat(dayTwo).extracting(ProposedExerciseResponse::code).containsExactly("EX_3", "EX_0", "EX_1");
    }
}
