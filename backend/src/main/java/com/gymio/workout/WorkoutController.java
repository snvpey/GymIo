package com.gymio.workout;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutSummaryResponse;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workouts")
public class WorkoutController {

    private final WorkoutService workoutService;

    public WorkoutController(WorkoutService workoutService) {
        this.workoutService = workoutService;
    }

    @GetMapping
    public Page<WorkoutSummaryResponse> list(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PageableDefault(size = 20) Pageable pageable) {
        return workoutService.list(authenticatedUser.id(), pageable);
    }

    @GetMapping("/{id}")
    public WorkoutDetailResponse getDetail(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        return workoutService.getDetail(authenticatedUser.id(), id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public WorkoutDetailResponse create(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody CreateOrUpdateWorkoutRequest request) {
        return workoutService.create(authenticatedUser.id(), request);
    }

    @PutMapping("/{id}")
    public WorkoutDetailResponse update(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PathVariable UUID id,
            @Valid @RequestBody CreateOrUpdateWorkoutRequest request) {
        return workoutService.update(authenticatedUser.id(), id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        workoutService.delete(authenticatedUser.id(), id);
    }
}
