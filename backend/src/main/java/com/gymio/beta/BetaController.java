package com.gymio.beta;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.beta.dto.ComparisonResponse;
import com.gymio.beta.dto.InterExerciseEstimationResponse;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/beta")
public class BetaController {

    private final ComparisonService comparisonService;
    private final InterExerciseEstimationService interExerciseEstimationService;

    public BetaController(ComparisonService comparisonService, InterExerciseEstimationService interExerciseEstimationService) {
        this.comparisonService = comparisonService;
        this.interExerciseEstimationService = interExerciseEstimationService;
    }

    @GetMapping("/comparisons/exercises/{exerciseId}")
    public ComparisonResponse compare(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID exerciseId) {
        return comparisonService.compare(authenticatedUser.id(), exerciseId);
    }

    @GetMapping("/estimations/exercises/{targetExerciseId}")
    public InterExerciseEstimationResponse estimate(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID targetExerciseId) {
        return interExerciseEstimationService.estimate(authenticatedUser.id(), targetExerciseId);
    }
}
