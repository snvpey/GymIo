package com.gymio.social;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.media.MediaUrlSigner;
import com.gymio.social.dto.CommentRequest;
import com.gymio.social.dto.CommentResponse;
import com.gymio.social.dto.KudosResponse;
import com.gymio.social.dto.PostRequest;
import com.gymio.social.dto.PostResponse;
import com.gymio.social.dto.ReportRequest;
import com.gymio.social.dto.RepostResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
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

/** Notes and articles (GYM-202). Every route needs a signed-in user. */
@RestController
@RequestMapping("/api/posts")
public class PostController {

    private final PostService postService;
    private final PostInteractionService interactionService;
    private final MediaUrlSigner mediaUrlSigner;

    public PostController(PostService postService, PostInteractionService interactionService, MediaUrlSigner mediaUrlSigner) {
        this.postService = postService;
        this.interactionService = interactionService;
        this.mediaUrlSigner = mediaUrlSigner;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PostResponse create(
            @AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody PostRequest request) {
        return postService.create(user.id(), request).withMediaUrls(mediaUrlSigner::toClientUrl);
    }

    @GetMapping("/{postId}")
    public PostResponse get(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID postId) {
        return postService.get(user.id(), postId).withMediaUrls(mediaUrlSigner::toClientUrl);
    }

    @PutMapping("/{postId}")
    public PostResponse update(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID postId,
            @Valid @RequestBody PostRequest request) {
        return postService.update(user.id(), postId, request).withMediaUrls(mediaUrlSigner::toClientUrl);
    }

    @DeleteMapping("/{postId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID postId) {
        postService.delete(user.id(), postId);
    }

    /** The user name is free text: query string, never the path. */
    @GetMapping("/by-author")
    public Page<PostResponse> byAuthor(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam String username,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return postService.byAuthor(user.id(), username, page, size).map(post -> post.withMediaUrls(mediaUrlSigner::toClientUrl));
    }

    /** GYM-224: « À découvrir » on Home, public posts of accounts the viewer does not follow. */
    @GetMapping("/discover")
    public Page<PostResponse> discover(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return postService.discover(user.id(), page, size).map(post -> post.withMediaUrls(mediaUrlSigner::toClientUrl));
    }

    /** GYM-235: posts reposted by an account, for the Repartages tab. Same user name rule as above. */
    @GetMapping("/reposted-by")
    public Page<PostResponse> repostedBy(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam String username,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return postService.repostedBy(user.id(), username, page, size).map(post -> post.withMediaUrls(mediaUrlSigner::toClientUrl));
    }

    @PostMapping("/{postId}/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void report(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID postId,
            @Valid @RequestBody(required = false) ReportRequest request) {
        postService.report(user.id(), postId, request == null ? null : request.reason());
    }

    // GYM-222: repost into the feed of one's followers (someone else's public post only).

    @PostMapping("/{postId}/repost")
    public RepostResponse repost(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID postId) {
        return postService.repost(user.id(), postId);
    }

    @DeleteMapping("/{postId}/repost")
    public RepostResponse removeRepost(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID postId) {
        return postService.removeRepost(user.id(), postId);
    }

    // GYM-220: « Bravo », comments and comment reports on a post, same rules as on a session.

    @PostMapping("/{postId}/kudos")
    public KudosResponse giveKudos(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID postId) {
        return interactionService.giveKudos(user.id(), postId);
    }

    @DeleteMapping("/{postId}/kudos")
    public KudosResponse removeKudos(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID postId) {
        return interactionService.removeKudos(user.id(), postId);
    }

    @GetMapping("/{postId}/comments")
    public List<CommentResponse> comments(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID postId) {
        return interactionService.comments(user.id(), postId).stream()
                .map(comment -> comment.withAvatarUrl(mediaUrlSigner::toClientUrl))
                .toList();
    }

    @PostMapping("/{postId}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    public CommentResponse addComment(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID postId,
            @Valid @RequestBody CommentRequest request) {
        return interactionService.addComment(user.id(), postId, request.body()).withAvatarUrl(mediaUrlSigner::toClientUrl);
    }

    @DeleteMapping("/{postId}/comments/{commentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteComment(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID postId, @PathVariable UUID commentId) {
        interactionService.deleteComment(user.id(), postId, commentId);
    }

    @PostMapping("/{postId}/comments/{commentId}/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reportComment(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID postId,
            @PathVariable UUID commentId,
            @Valid @RequestBody(required = false) ReportRequest request) {
        interactionService.reportComment(user.id(), postId, commentId, request == null ? null : request.reason());
    }
}
