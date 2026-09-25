package com.gymio.recommendation;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.recommendation.dto.WorkoutBuilderRequest;
import com.gymio.recommendation.dto.WorkoutBuilderResponse;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/recommendations")
public class WorkoutBuilderController {

    private final WorkoutBuilderService workoutBuilderService;

    public WorkoutBuilderController(WorkoutBuilderService workoutBuilderService) {
        this.workoutBuilderService = workoutBuilderService;
    }

    @PostMapping("/workout-builder")
    public WorkoutBuilderResponse generate(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody WorkoutBuilderRequest request) {
        return workoutBuilderService.generate(authenticatedUser.id(), request);
    }
}
