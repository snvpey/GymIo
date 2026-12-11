package com.gymio.social;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.media.MediaUrlSigner;
import com.gymio.social.dto.FollowStateResponse;
import com.gymio.social.dto.ProfileSummaryResponse;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Follows, follow requests and blocks of the signed-in user (GYM-166). The other account is named
 * by its user name in the query string (free text, see {@link PublicProfileController}).
 */
@RestController
@RequestMapping("/api/social")
public class SocialController {

    private final FollowService followService;
    private final MediaUrlSigner mediaUrlSigner;

    public SocialController(FollowService followService, MediaUrlSigner mediaUrlSigner) {
        this.followService = followService;
        this.mediaUrlSigner = mediaUrlSigner;
    }

    @PostMapping("/follows")
    public FollowStateResponse follow(
            @AuthenticationPrincipal AuthenticatedUser user, @RequestParam String username) {
        return followService.follow(user.id(), username);
    }

    @DeleteMapping("/follows")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unfollow(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam String username) {
        followService.unfollow(user.id(), username);
    }

    @GetMapping("/following")
    public List<ProfileSummaryResponse> following(@AuthenticationPrincipal AuthenticatedUser user) {
        return signed(followService.following(user.id()));
    }

    @GetMapping("/followers")
    public List<ProfileSummaryResponse> followers(@AuthenticationPrincipal AuthenticatedUser user) {
        return signed(followService.followers(user.id()));
    }

    @DeleteMapping("/followers")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeFollower(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam String username) {
        followService.removeFollower(user.id(), username);
    }

    @GetMapping("/follow-requests")
    public List<ProfileSummaryResponse> pendingRequests(@AuthenticationPrincipal AuthenticatedUser user) {
        return signed(followService.pendingRequests(user.id()));
    }

    @PostMapping("/follow-requests/accept")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void acceptRequest(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam String username) {
        followService.acceptRequest(user.id(), username);
    }

    @PostMapping("/follow-requests/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void declineRequest(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam String username) {
        followService.declineRequest(user.id(), username);
    }

    @GetMapping("/blocks")
    public List<ProfileSummaryResponse> blocked(@AuthenticationPrincipal AuthenticatedUser user) {
        return signed(followService.blocked(user.id()));
    }

    @PostMapping("/blocks")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void block(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam String username) {
        followService.block(user.id(), username);
    }

    @DeleteMapping("/blocks")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unblock(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam String username) {
        followService.unblock(user.id(), username);
    }

    private List<ProfileSummaryResponse> signed(List<ProfileSummaryResponse> profiles) {
        return profiles.stream()
                .map(profile -> profile.withAvatarUrl(mediaUrlSigner::toClientUrl))
                .toList();
    }
}
