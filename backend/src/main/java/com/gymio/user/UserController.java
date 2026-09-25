package com.gymio.user;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.user.dto.BodyMeasurementRequest;
import com.gymio.user.dto.BodyMeasurementResponse;
import com.gymio.user.dto.UpdateAvatarRequest;
import com.gymio.user.dto.UpdateProfileRequest;
import com.gymio.user.dto.UpdateUserPreferenceRequest;
import com.gymio.user.dto.UserPreferenceResponse;
import com.gymio.user.dto.UserProfileResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users/me")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping
    public UserProfileResponse getProfile(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return userService.getProfile(authenticatedUser.id());
    }

    @PutMapping
    public UserProfileResponse updateProfile(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody UpdateProfileRequest request) {
        return userService.updateProfile(authenticatedUser.id(), request);
    }

    @PutMapping("/avatar")
    public UserProfileResponse updateAvatar(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody UpdateAvatarRequest request) {
        return userService.updateAvatar(authenticatedUser.id(), request);
    }

    @PostMapping("/body-measurements")
    @ResponseStatus(HttpStatus.CREATED)
    public BodyMeasurementResponse recordBodyMeasurement(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody BodyMeasurementRequest request) {
        return userService.recordBodyMeasurement(authenticatedUser.id(), request);
    }

    @GetMapping("/body-measurements")
    public Page<BodyMeasurementResponse> getBodyMeasurementHistory(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PageableDefault(size = 20) Pageable pageable) {
        return userService.getBodyMeasurementHistory(authenticatedUser.id(), pageable);
    }

    @GetMapping("/preferences")
    public UserPreferenceResponse getPreferences(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return userService.getPreferences(authenticatedUser.id());
    }

    @PutMapping("/preferences")
    public UserPreferenceResponse updatePreferences(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @RequestBody UpdateUserPreferenceRequest request) {
        return userService.updatePreferences(authenticatedUser.id(), request);
    }
}
