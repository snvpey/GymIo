package com.gymio.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.gymio.ai.AIRankingContext;
import com.gymio.ai.AIService;
import com.gymio.common.enums.MuscleRole;
import com.gymio.common.enums.VarietyPreference;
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

    private WorkoutBuilderService service;

    private UUID benchPressId;
    private UUID pushUpId;

    @BeforeEach
    void setUp() {
        service = new WorkoutBuilderService(exerciseService, sessionExerciseRepository, setRepository, aiService);

        benchPressId = UUID.randomUUID();
        pushUpId = UUID.randomUUID();

        ExerciseSummaryResponse benchPress = new ExerciseSummaryResponse(
                benchPressId, "BENCH_PRESS", "Développé couché", true, "PUSH", Set.of(),
                List.of(new MuscleTargetResponse("CHEST", MuscleRole.PRIMARY)), null, null, null);
        ExerciseSummaryResponse pushUp = new ExerciseSummaryResponse(
                pushUpId, "PUSH_UP", "Pompe", true, "PUSH", Set.of(),
                List.of(new MuscleTargetResponse("CHEST", MuscleRole.PRIMARY)), null, null, null);

        Page<ExerciseSummaryResponse> page = new PageImpl<>(List.of(benchPress, pushUp));
        when(exerciseService.search(any(), eq("CHEST"), any(), any(), any())).thenReturn(page);
        when(sessionExerciseRepository.findBySession_UserId(any())).thenReturn(List.of());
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
}
