package com.gymio.statistics;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.statistics.dto.MuscleStatisticsResponse;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/statistics")
public class StatisticsController {

    private final StatisticsService statisticsService;

    public StatisticsController(StatisticsService statisticsService) {
        this.statisticsService = statisticsService;
    }

    @GetMapping("/muscles")
    public List<MuscleStatisticsResponse> getMuscleStatistics(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return statisticsService.getMuscleStatistics(authenticatedUser.id());
    }
}
