package com.gymio.social;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.media.MediaUrlSigner;
import com.gymio.social.dto.PostRequest;
import com.gymio.social.dto.PostResponse;
import com.gymio.social.dto.ReportRequest;
import jakarta.validation.Valid;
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
    private final MediaUrlSigner mediaUrlSigner;

    public PostController(PostService postService, MediaUrlSigner mediaUrlSigner) {
        this.postService = postService;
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

    @PostMapping("/{postId}/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void report(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID postId,
            @Valid @RequestBody(required = false) ReportRequest request) {
        postService.report(user.id(), postId, request == null ? null : request.reason());
    }
}
