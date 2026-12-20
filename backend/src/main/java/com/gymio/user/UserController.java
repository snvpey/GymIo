package com.gymio.user;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.media.MediaUrlSigner;
import com.gymio.user.dto.BodyMeasurementRequest;
import com.gymio.user.dto.BodyMeasurementResponse;
import com.gymio.user.dto.SessionGoalsRequest;
import com.gymio.user.dto.SessionGoalsResponse;
import com.gymio.user.dto.UpdateAvatarRequest;
import com.gymio.user.dto.UpdateBioRequest;
import com.gymio.user.dto.UpdateProfileRequest;
import com.gymio.user.dto.UserProfileResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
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
    private final MediaUrlSigner mediaUrlSigner;

    // The stored avatar reference is canonical and unsigned; it is signed on the way out (KAN-107).
    public UserController(UserService userService, MediaUrlSigner mediaUrlSigner) {
        this.userService = userService;
        this.mediaUrlSigner = mediaUrlSigner;
    }

    @GetMapping
    public UserProfileResponse getProfile(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return userService.getProfile(authenticatedUser.id()).withAvatarUrl(mediaUrlSigner::toClientUrl);
    }

    @PutMapping
    public UserProfileResponse updateProfile(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody UpdateProfileRequest request) {
        return userService.updateProfile(authenticatedUser.id(), request).withAvatarUrl(mediaUrlSigner::toClientUrl);
    }

    @PutMapping("/avatar")
    public UserProfileResponse updateAvatar(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody UpdateAvatarRequest request) {
        return userService.updateAvatar(authenticatedUser.id(), request).withAvatarUrl(mediaUrlSigner::toClientUrl);
    }

    /** Bio of the profile (GYM-218): at most 160 characters and 4 lines, blank removes it. */
    @PutMapping("/bio")
    public UserProfileResponse updateBio(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody UpdateBioRequest request) {
        return userService.updateBio(authenticatedUser.id(), request.bio()).withAvatarUrl(mediaUrlSigner::toClientUrl);
    }

    /** Session goals per week, month and year, each optional (GYM-212). */
    @GetMapping("/goals")
    public SessionGoalsResponse getSessionGoals(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return userService.getSessionGoals(authenticatedUser.id());
    }

    @PutMapping("/goals")
    public SessionGoalsResponse updateSessionGoals(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody SessionGoalsRequest request) {
        return userService.updateSessionGoals(authenticatedUser.id(), request);
    }

    @PostMapping("/body-measurements")
    @ResponseStatus(HttpStatus.CREATED)
    public BodyMeasurementResponse recordBodyMeasurement(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody BodyMeasurementRequest request) {
        return userService.recordBodyMeasurement(authenticatedUser.id(), request);
    }

    @DeleteMapping("/body-measurements")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAllBodyMeasurements(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        userService.deleteAllBodyMeasurements(authenticatedUser.id());
    }

    @GetMapping("/body-measurements")
    public Page<BodyMeasurementResponse> getBodyMeasurementHistory(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PageableDefault(size = 20) Pageable pageable) {
        return userService.getBodyMeasurementHistory(authenticatedUser.id(), pageable);
    }
}
