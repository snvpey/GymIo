package com.gymio.achievement;

import com.gymio.achievement.dto.AchievementResponse;
import com.gymio.achievement.dto.AchievementSummaryResponse;
import com.gymio.auth.security.AuthenticatedUser;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/achievements")
public class AchievementController {

    private final AchievementService achievementService;

    public AchievementController(AchievementService achievementService) {
        this.achievementService = achievementService;
    }

    @GetMapping
    public List<AchievementResponse> getAchievements(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return achievementService.getAchievements(authenticatedUser.id());
    }

    @GetMapping("/summary")
    public AchievementSummaryResponse getSummary(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return achievementService.getSummary(authenticatedUser.id());
    }
}
