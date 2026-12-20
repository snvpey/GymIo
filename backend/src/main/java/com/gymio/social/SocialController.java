package com.gymio.social;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.media.MediaUrlSigner;
import com.gymio.social.dto.CommentRequest;
import com.gymio.social.dto.CommentResponse;
import com.gymio.social.dto.FeedItemResponse;
import com.gymio.social.dto.KudosResponse;
import com.gymio.social.dto.ReportRequest;
import com.gymio.social.dto.FollowStateResponse;
import com.gymio.social.dto.FollowStatsResponse;
import com.gymio.social.dto.HomeFeedResponse;
import com.gymio.social.dto.ProfileSummaryResponse;
import com.gymio.social.dto.SessionSharingRequest;
import com.gymio.social.dto.SessionSharingResponse;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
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
    private final FeedService feedService;
    private final SessionInteractionService interactionService;
    private final HomeFeedService homeFeedService;
    private final MediaUrlSigner mediaUrlSigner;

    public SocialController(
            FollowService followService,
            FeedService feedService,
            SessionInteractionService interactionService,
            HomeFeedService homeFeedService,
            MediaUrlSigner mediaUrlSigner) {
        this.followService = followService;
        this.feedService = feedService;
        this.interactionService = interactionService;
        this.homeFeedService = homeFeedService;
        this.mediaUrlSigner = mediaUrlSigner;
    }

    // GYM-168: kudos, comments and reports on a shared session.

    @PostMapping("/sessions/{sessionId}/kudos")
    public KudosResponse giveKudos(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID sessionId) {
        return interactionService.giveKudos(user.id(), sessionId);
    }

    @DeleteMapping("/sessions/{sessionId}/kudos")
    public KudosResponse removeKudos(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID sessionId) {
        return interactionService.removeKudos(user.id(), sessionId);
    }

    @GetMapping("/sessions/{sessionId}/comments")
    public List<CommentResponse> comments(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID sessionId) {
        return interactionService.comments(user.id(), sessionId).stream()
                .map(comment -> comment.withAvatarUrl(mediaUrlSigner::toClientUrl))
                .toList();
    }

    @PostMapping("/sessions/{sessionId}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    public CommentResponse addComment(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID sessionId,
            @Valid @RequestBody CommentRequest request) {
        return interactionService.addComment(user.id(), sessionId, request.body()).withAvatarUrl(mediaUrlSigner::toClientUrl);
    }

    @DeleteMapping("/sessions/{sessionId}/comments/{commentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteComment(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID sessionId, @PathVariable UUID commentId) {
        interactionService.deleteComment(user.id(), sessionId, commentId);
    }

    @PostMapping("/sessions/{sessionId}/comments/{commentId}/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reportComment(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID sessionId,
            @PathVariable UUID commentId,
            @Valid @RequestBody(required = false) ReportRequest request) {
        interactionService.reportComment(user.id(), sessionId, commentId, request == null ? null : request.reason());
    }

    /** Activity feed (GYM-167): shared sessions of the accounts followed, most recent first. */
    @GetMapping("/feed")
    public Page<FeedItemResponse> feed(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return feedService.getFeed(user.id(), page, size).map(item -> item.withAvatarUrl(mediaUrlSigner::toClientUrl));
    }

    /**
     * Home feed (GYM-201): shared sessions, notes and articles of the accounts followed and of the
     * user, most recent first. {@code before}: the {@code nextBefore} of the previous page.
     */
    @GetMapping("/home-feed")
    public HomeFeedResponse homeFeed(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant before,
            @RequestParam(defaultValue = "20") int size) {
        return homeFeedService.getHomeFeed(user.id(), before, size).withMediaUrls(mediaUrlSigner::toClientUrl);
    }

    /** Shares one of the user's own completed sessions in the feed, or takes it back (GYM-167). */
    @PutMapping("/sessions/{sessionId}/sharing")
    public SessionSharingResponse setSessionSharing(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID sessionId,
            @Valid @RequestBody SessionSharingRequest request) {
        return feedService.setSharing(user.id(), sessionId, request.shared());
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

    /** Followers and follows counts with their change over the last 7 days (GYM-214). */
    @GetMapping("/me/stats")
    public FollowStatsResponse stats(@AuthenticationPrincipal AuthenticatedUser user) {
        return followService.stats(user.id());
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
