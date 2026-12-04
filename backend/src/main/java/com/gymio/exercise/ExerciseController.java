package com.gymio.exercise;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.common.enums.MeasurementProfile;
import com.gymio.exercise.dto.CreateExerciseRequest;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.exercise.dto.ExerciseSummaryResponse;
import com.gymio.exercise.dto.MuscleSearchResultResponse;
import com.gymio.media.MediaUrlSigner;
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
    private final MediaUrlSigner mediaUrlSigner;

    // Media URLs are signed here, after the service layer, so the cached service responses
    // (EXERCISE_DETAIL, EXERCISE_MUSCLE_SEARCH) only ever hold canonical unsigned references (KAN-107).
    public ExerciseController(ExerciseService exerciseService, MediaUrlSigner mediaUrlSigner) {
        this.exerciseService = exerciseService;
        this.mediaUrlSigner = mediaUrlSigner;
    }

    @GetMapping
    public Page<ExerciseSummaryResponse> search(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam(required = false) String muscle,
            @RequestParam(required = false) MeasurementProfile measurementProfile,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20) Pageable pageable) {
        return exerciseService
                .search(authenticatedUser.id(), muscle, measurementProfile, q, pageable)
                .map(exercise -> exercise.withMediaUrls(mediaUrlSigner::toClientUrl));
    }

    @GetMapping("/by-muscles")
    public List<MuscleSearchResultResponse> searchByMuscleSelection(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam(required = false) List<String> main,
            @RequestParam(required = false) List<String> sub) {
        return exerciseService
                .searchByMuscleSelection(
                        authenticatedUser.id(), main != null ? main : List.of(), sub != null ? sub : List.of())
                .stream()
                .map(result -> result.withMediaUrls(mediaUrlSigner::toClientUrl))
                .toList();
    }

    /** GYM-150: resolves the catalog codes of a ready-made workout, in the order given. */
    @GetMapping("/by-codes")
    public List<ExerciseSummaryResponse> findByCodes(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @RequestParam List<String> codes) {
        return exerciseService.findByCodes(authenticatedUser.id(), codes).stream()
                .map(exercise -> exercise.withMediaUrls(mediaUrlSigner::toClientUrl))
                .toList();
    }

    @GetMapping("/{id}")
    public ExerciseDetailResponse getDetail(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        return exerciseService.getDetail(authenticatedUser.id(), id).withMediaUrls(mediaUrlSigner::toClientUrl);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ExerciseDetailResponse create(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody CreateExerciseRequest request) {
        return exerciseService
                .createCustomExercise(authenticatedUser.id(), request)
                .withMediaUrls(mediaUrlSigner::toClientUrl);
    }
}
