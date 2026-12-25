package com.gymio.social;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.media.MediaUrlSigner;
import com.gymio.social.dto.FeedItemResponse;
import com.gymio.social.dto.ProfileSuggestionResponse;
import com.gymio.social.dto.ProfileSummaryResponse;
import com.gymio.social.dto.PublicProfileResponse;
import com.gymio.social.dto.PublicProfileSettingsRequest;
import com.gymio.social.dto.PublicProfileSettingsResponse;
import com.gymio.social.dto.ReportRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public profile settings of the signed-in user, profile pages by user name and account search
 * (GYM-165). Every route needs a signed-in user (default security rule): profiles are visible
 * inside the app only, never on the open web.
 *
 * <p>The avatar is part of what even a private profile shows, so it is signed for the viewer
 * like the owner's own avatar (KAN-107): a signed URL is the only way the app can load it.
 */
@RestController
public class PublicProfileController {

    private final PublicProfileService publicProfileService;
    private final MediaUrlSigner mediaUrlSigner;

    public PublicProfileController(PublicProfileService publicProfileService, MediaUrlSigner mediaUrlSigner) {
        this.publicProfileService = publicProfileService;
        this.mediaUrlSigner = mediaUrlSigner;
    }

    @GetMapping("/api/users/me/public-profile")
    public PublicProfileSettingsResponse getSettings(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return publicProfileService.getSettings(authenticatedUser.id());
    }

    @PutMapping("/api/users/me/public-profile")
    public PublicProfileSettingsResponse updateSettings(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @Valid @RequestBody PublicProfileSettingsRequest request) {
        return publicProfileService.updateSettings(authenticatedUser.id(), request);
    }

    /** GYM-224: accounts to follow, for « Personnes à suivre » on Home. */
    @GetMapping("/api/profiles/suggestions")
    public List<ProfileSuggestionResponse> suggestions(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam(defaultValue = "10") int limit) {
        return publicProfileService.suggestions(authenticatedUser.id(), limit).stream()
                .map(profile -> profile.withAvatarUrl(mediaUrlSigner::toClientUrl))
                .toList();
    }

    @GetMapping("/api/profiles/search")
    public List<ProfileSummaryResponse> search(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam(name = "q", required = false) String query) {
        return publicProfileService.search(authenticatedUser.id(), query).stream()
                .map(profile -> profile.withAvatarUrl(mediaUrlSigner::toClientUrl))
                .toList();
    }

    /**
     * The user name goes in the query string, not the path: a user name is free text (spaces,
     * slashes...) and an encoded slash in a path is refused by the security firewall.
     */
    @GetMapping("/api/profiles/by-username")
    public PublicProfileResponse getProfile(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @RequestParam String username) {
        return publicProfileService
                .getProfile(authenticatedUser.id(), username)
                .withAvatarUrl(mediaUrlSigner::toClientUrl);
    }

    /** Shared sessions of a profile (GYM-210, Activités tab): owner and accepted followers only. */
    @GetMapping("/api/profiles/activities")
    public Page<FeedItemResponse> activities(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam String username,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return publicProfileService
                .getActivities(authenticatedUser.id(), username, page, size)
                .map(item -> item.withAvatarUrl(mediaUrlSigner::toClientUrl));
    }

    /** Reports a profile (GYM-210), from the « ... » menu of the profile. */
    @PostMapping("/api/profiles/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void report(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @RequestParam String username,
            @Valid @RequestBody(required = false) ReportRequest request) {
        publicProfileService.reportProfile(authenticatedUser.id(), username, request == null ? null : request.reason());
    }
}
