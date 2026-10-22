package com.gymio.constraint;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.constraint.dto.PhysicalConstraintsRequest;
import com.gymio.constraint.dto.PhysicalConstraintsResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users/me/physical-constraints")
public class PhysicalConstraintController {

    private final PhysicalConstraintService physicalConstraintService;

    public PhysicalConstraintController(PhysicalConstraintService physicalConstraintService) {
        this.physicalConstraintService = physicalConstraintService;
    }

    @GetMapping
    public PhysicalConstraintsResponse get(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return physicalConstraintService.get(authenticatedUser.id());
    }

    @PutMapping
    public PhysicalConstraintsResponse replace(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @Valid @RequestBody PhysicalConstraintsRequest request) {
        return physicalConstraintService.replace(authenticatedUser.id(), request.bodyAreas());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAll(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        physicalConstraintService.deleteAll(authenticatedUser.id());
    }
}
