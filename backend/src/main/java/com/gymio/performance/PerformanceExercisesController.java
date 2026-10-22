package com.gymio.performance;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.performance.dto.ExerciseLevelResponse;
import com.gymio.performance.dto.ExerciseWithDataResponse;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Cross-exercise performance endpoint distinct from {@link PerformanceController} (scoped to one
 * exercise) and {@link PerformanceRecordsController} (the 1RM-based "Vault" leaderboard). Backs
 * the Évolution tab's exercise picker, which should only offer exercises the user already has
 * data for.
 */
@RestController
@RequestMapping("/api/performance/exercises")
public class PerformanceExercisesController {

    private final PerformanceService performanceService;
    private final ExerciseLevelService exerciseLevelService;

    public PerformanceExercisesController(
            PerformanceService performanceService, ExerciseLevelService exerciseLevelService) {
        this.performanceService = performanceService;
        this.exerciseLevelService = exerciseLevelService;
    }

    @GetMapping
    public List<ExerciseWithDataResponse> getExercisesWithData(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return performanceService.getExercisesWithData(authenticatedUser.id());
    }

    /**
     * Level on every exercise the user has recorded sets for (Besoin.txt section 9). Base of the
     * future global calculated level.
     */
    @GetMapping("/levels")
    public List<ExerciseLevelResponse> getLevels(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return exerciseLevelService.getLevels(authenticatedUser.id());
    }
}
