package com.gymio.session;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.session.dto.WeeklyProgressResponse;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Weekly figures of the Progrès screen (GYM-211), for the signed-in user only. */
@RestController
public class WeeklyProgressController {

    private final WeeklyProgressService weeklyProgressService;

    public WeeklyProgressController(WeeklyProgressService weeklyProgressService) {
        this.weeklyProgressService = weeklyProgressService;
    }

    @GetMapping("/api/workout-sessions/weekly-progress")
    public WeeklyProgressResponse getWeeklyProgress(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam(defaultValue = "" + WeeklyProgressService.DEFAULT_WEEKS) int weeks) {
        return weeklyProgressService.getWeeklyProgress(authenticatedUser.id(), weeks);
    }
}
