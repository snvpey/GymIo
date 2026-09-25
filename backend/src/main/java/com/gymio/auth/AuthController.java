package com.gymio.auth;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.AvailabilityResponse;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.auth.security.AuthenticatedUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        return authService.register(request);
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    // Real-time availability checks used while the user is still typing on the registration
    // form, so a taken email/pseudo is flagged before submit rather than only after (item 1).
    @GetMapping("/availability/email")
    public AvailabilityResponse checkEmailAvailability(@RequestParam String value) {
        return authService.checkEmailAvailability(value);
    }

    @GetMapping("/availability/display-name")
    public AvailabilityResponse checkDisplayNameAvailability(@RequestParam String value) {
        return authService.checkDisplayNameAvailability(value);
    }

    @GetMapping("/me")
    public UserSummaryResponse me(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return authService.getCurrentUser(authenticatedUser.id());
    }
}
