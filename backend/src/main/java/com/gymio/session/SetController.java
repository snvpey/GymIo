package com.gymio.session;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SetResponse;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SetController {

    private final SetService setService;

    public SetController(SetService setService) {
        this.setService = setService;
    }

    @PostMapping("/api/workout-sessions/{sessionId}/session-exercises/{sessionExerciseId}/sets")
    @ResponseStatus(HttpStatus.CREATED)
    public SetResponse create(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PathVariable UUID sessionId,
            @PathVariable UUID sessionExerciseId,
            @Valid @RequestBody CreateSetRequest request) {
        return setService.create(authenticatedUser.id(), sessionExerciseId, request);
    }

    @PutMapping("/api/sets/{id}")
    public SetResponse update(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PathVariable UUID id,
            @Valid @RequestBody CreateSetRequest request) {
        return setService.update(authenticatedUser.id(), id, request);
    }

    @DeleteMapping("/api/sets/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        setService.delete(authenticatedUser.id(), id);
    }
}
