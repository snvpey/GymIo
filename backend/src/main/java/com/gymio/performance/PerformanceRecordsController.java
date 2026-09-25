package com.gymio.performance;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.performance.dto.TopRecordResponse;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Cross-exercise performance endpoints — as opposed to {@link PerformanceController}, which is
 * scoped to a single exercise. Backs the "The Vault" leaderboard on the home screen.
 */
@RestController
@RequestMapping("/api/performance/records")
public class PerformanceRecordsController {

    private final PerformanceService performanceService;

    public PerformanceRecordsController(PerformanceService performanceService) {
        this.performanceService = performanceService;
    }

    @GetMapping("/top")
    public List<TopRecordResponse> getTopRecords(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam(defaultValue = "5") int limit) {
        return performanceService.getTopRecords(authenticatedUser.id(), limit);
    }
}
