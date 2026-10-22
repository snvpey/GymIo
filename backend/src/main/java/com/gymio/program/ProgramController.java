package com.gymio.program;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.program.dto.CreateProgramRequest;
import com.gymio.program.dto.ProgramDetailResponse;
import com.gymio.program.dto.ProgramSummaryResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/programs")
public class ProgramController {

    private final ProgramService programService;

    public ProgramController(ProgramService programService) {
        this.programService = programService;
    }

    @GetMapping
    public List<ProgramSummaryResponse> list(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return programService.list(authenticatedUser.id());
    }

    @GetMapping("/{id}")
    public ProgramDetailResponse getDetail(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        return programService.getDetail(authenticatedUser.id(), id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProgramDetailResponse create(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody CreateProgramRequest request) {
        return programService.create(authenticatedUser.id(), request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        programService.delete(authenticatedUser.id(), id);
    }
}
