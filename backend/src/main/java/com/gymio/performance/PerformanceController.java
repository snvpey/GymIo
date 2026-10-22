package com.gymio.performance;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.performance.dto.ExerciseLevelResponse;
import com.gymio.performance.dto.LastPerformanceResponse;
import com.gymio.performance.dto.PersonalRecordsResponse;
import com.gymio.performance.dto.ProgressionPointResponse;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/performance/exercises/{exerciseId}")
public class PerformanceController {

    private final PerformanceService performanceService;
    private final ExerciseLevelService exerciseLevelService;

    public PerformanceController(PerformanceService performanceService, ExerciseLevelService exerciseLevelService) {
        this.performanceService = performanceService;
        this.exerciseLevelService = exerciseLevelService;
    }

    @GetMapping("/last")
    public LastPerformanceResponse getLastPerformance(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID exerciseId) {
        return performanceService.getLastPerformance(authenticatedUser.id(), exerciseId);
    }

    @GetMapping("/records")
    public PersonalRecordsResponse getRecords(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID exerciseId) {
        return performanceService.getRecords(authenticatedUser.id(), exerciseId);
    }

    @GetMapping("/progression")
    public List<ProgressionPointResponse> getProgression(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PathVariable UUID exerciseId,
            @RequestParam ProgressionMetric metric,
            @RequestParam(defaultValue = "ALL") ProgressionPeriod period) {
        return performanceService.getProgression(authenticatedUser.id(), exerciseId, metric, period);
    }

    /** Level of the current user on this exercise (Besoin.txt section 9), always an estimate. */
    @GetMapping("/level")
    public ExerciseLevelResponse getLevel(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID exerciseId) {
        return exerciseLevelService.getLevel(authenticatedUser.id(), exerciseId);
    }
}
