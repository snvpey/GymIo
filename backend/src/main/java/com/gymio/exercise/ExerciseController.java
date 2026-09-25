package com.gymio.exercise;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.common.enums.MeasurementProfile;
import com.gymio.exercise.dto.CreateExerciseRequest;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.exercise.dto.ExerciseSummaryResponse;
import com.gymio.exercise.dto.MuscleSearchResultResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/exercises")
public class ExerciseController {

    private final ExerciseService exerciseService;

    public ExerciseController(ExerciseService exerciseService) {
        this.exerciseService = exerciseService;
    }

    @GetMapping
    public Page<ExerciseSummaryResponse> search(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam(required = false) String muscle,
            @RequestParam(required = false) MeasurementProfile measurementProfile,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20) Pageable pageable) {
        return exerciseService.search(authenticatedUser.id(), muscle, measurementProfile, q, pageable);
    }

    @GetMapping("/by-muscles")
    public List<MuscleSearchResultResponse> searchByMuscleSelection(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam(required = false) List<String> main,
            @RequestParam(required = false) List<String> sub) {
        return exerciseService.searchByMuscleSelection(
                authenticatedUser.id(), main != null ? main : List.of(), sub != null ? sub : List.of());
    }

    @GetMapping("/{id}")
    public ExerciseDetailResponse getDetail(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        return exerciseService.getDetail(authenticatedUser.id(), id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ExerciseDetailResponse create(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody CreateExerciseRequest request) {
        return exerciseService.createCustomExercise(authenticatedUser.id(), request);
    }
}
