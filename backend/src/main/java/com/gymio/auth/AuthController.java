package com.gymio.auth;

import com.gymio.auth.apple.AppleAuthService;
import com.gymio.auth.dto.AppleLoginRequest;
import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.AvailabilityResponse;
import com.gymio.auth.dto.GoogleConfigResponse;
import com.gymio.auth.dto.GoogleLoginRequest;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.PhoneCodeRequest;
import com.gymio.auth.dto.PhoneVerifyRequest;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.auth.google.GoogleAuthService;
import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.auth.verification.PhoneVerificationService;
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
    private final PhoneVerificationService phoneVerificationService;
    private final GoogleAuthService googleAuthService;
    private final AppleAuthService appleAuthService;

    public AuthController(
            AuthService authService,
            PhoneVerificationService phoneVerificationService,
            GoogleAuthService googleAuthService,
            AppleAuthService appleAuthService) {
        this.authService = authService;
        this.phoneVerificationService = phoneVerificationService;
        this.googleAuthService = googleAuthService;
        this.appleAuthService = appleAuthService;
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

    /** Ends the onboarding of an account created by Apple or Google (GYM-161). */
    @PostMapping("/me/profile-complete")
    public UserSummaryResponse completeProfile(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return authService.completeProfile(authenticatedUser.id());
    }

    @PostMapping("/phone/send-code")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void sendPhoneCode(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @Valid @RequestBody(required = false) PhoneCodeRequest request) {
        phoneVerificationService.sendCode(authenticatedUser.id(), request == null ? null : request.phoneNumber());
    }

    @PostMapping("/phone/verify")
    public UserSummaryResponse verifyPhone(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody PhoneVerifyRequest request) {
        return phoneVerificationService.verifyCode(authenticatedUser.id(), request.code());
    }

    /** Public (KAN-30): web client id for the Google button, null when Google sign-in is off. */
    @GetMapping("/google/config")
    public GoogleConfigResponse googleConfig() {
        return new GoogleConfigResponse(googleAuthService.clientId());
    }

    /** Public (KAN-30): signs in, links or creates the account from a Google ID token. */
    @PostMapping("/google")
    public AuthResponse loginWithGoogle(@Valid @RequestBody GoogleLoginRequest request) {
        return googleAuthService.login(request.idToken());
    }

    /** Public: signs in, links or creates the account from an Apple ID token (iOS app). */
    @PostMapping("/apple")
    public AuthResponse loginWithApple(@Valid @RequestBody AppleLoginRequest request) {
        return appleAuthService.login(
                request.idToken(), request.authorizationCode(), request.firstName(), request.lastName());
    }
}
