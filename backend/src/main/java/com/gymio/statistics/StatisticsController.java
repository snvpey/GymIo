package com.gymio.statistics;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.statistics.dto.MuscleStatisticsResponse;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/statistics")
public class StatisticsController {

    private final StatisticsService statisticsService;

    public StatisticsController(StatisticsService statisticsService) {
        this.statisticsService = statisticsService;
    }

    /**
     * @param sinceDays when provided, restricts the analysis to sessions started in the last N
     *     days (the Évolution tab's "3 muscles les plus ciblés ces 30 derniers jours" card uses
     *     sinceDays=30) — omitted, the response covers all-time history as before.
     */
    @GetMapping("/muscles")
    public List<MuscleStatisticsResponse> getMuscleStatistics(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam(required = false) Integer sinceDays) {
        Instant since = sinceDays == null ? null : Instant.now().minus(sinceDays, ChronoUnit.DAYS);
        return statisticsService.getMuscleStatistics(authenticatedUser.id(), since);
    }
}
