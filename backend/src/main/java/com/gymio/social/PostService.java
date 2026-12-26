package com.gymio.social;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.fonte.FonteService;
import com.gymio.fonte.FonteSource;
import com.gymio.media.MediaStorageService;
import com.gymio.media.MediaUrls;
import com.gymio.social.dto.PostRequest;
import com.gymio.social.dto.PostResponse;
import com.gymio.social.dto.RepostResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Notes and articles (GYM-202). Who may read a post lives here, in one place: its author; else,
 * unless one blocked the other, an accepted follower of the author, or anyone signed in when the
 * post is PUBLIC and the author's profile is public. A post the viewer reported disappears for
 * them at once (same moderation as the comments, GYM-168). Only the author edits or deletes.
 * A post never carries health data: it is free text written by its author. GYM-222: someone else's
 * PUBLIC post of a public profile can be reposted into the feed of the reposter's followers; the
 * repost is read with the post's own rules at every read and goes with the post or the account.
 */
@Service
public class PostService {

    static final int NOTE_MAX_LENGTH = 500;
    static final int ARTICLE_MAX_LENGTH = 20_000;
    static final int MAX_PAGE_SIZE = 50;
    static final int WORDS_PER_MINUTE = 200;
    /** Same photo rules as the avatar (GYM-125). */
    static final Set<String> IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "heic", "heif", "webp");
    static final long IMAGE_MAX_BYTES = 5L * 1024 * 1024;
    /** Stands for "no reported post": an empty NOT IN list matches nothing in some databases. */
    private static final UUID NO_ID = new UUID(0L, 0L);

    private static final Logger log = LoggerFactory.getLogger(PostService.class);

    private final PostRepository postRepository;
    private final PostReportRepository reportRepository;
    private final UserRepository userRepository;
    private final FollowRepository followRepository;
    private final UserBlockRepository userBlockRepository;
    private final MediaStorageService mediaStorageService;
    private final PostKudosRepository kudosRepository;
    private final PostCommentRepository commentRepository;
    private final PostRepostRepository repostRepository;

    private final FonteService fonteService;

    public PostService(
            PostRepository postRepository,
            PostReportRepository reportRepository,
            UserRepository userRepository,
            FollowRepository followRepository,
            UserBlockRepository userBlockRepository,
            MediaStorageService mediaStorageService,
            PostKudosRepository kudosRepository,
            PostCommentRepository commentRepository,
            PostRepostRepository repostRepository,
            FonteService fonteService) {
        this.fonteService = fonteService;
        this.postRepository = postRepository;
        this.reportRepository = reportRepository;
        this.userRepository = userRepository;
        this.followRepository = followRepository;
        this.userBlockRepository = userBlockRepository;
        this.mediaStorageService = mediaStorageService;
        this.kudosRepository = kudosRepository;
        this.commentRepository = commentRepository;
        this.repostRepository = repostRepository;
    }

    @Transactional
    public PostResponse create(UUID authorId, PostRequest request) {
        User author = userRepository.findById(authorId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Post post = new Post(author, request.type());
        applyContent(post, author, request, false);
        Post saved = postRepository.save(post);
        // GYM-215: a published note or article earns Fonte (within the daily cap).
        fonteService.award(authorId, FonteSource.POST, saved.getId());
        return toResponse(saved, authorId);
    }

    @Transactional
    public PostResponse update(UUID authorId, UUID postId, PostRequest request) {
        Post post = requireOwnPost(authorId, postId);
        if (request.type() != post.getType()) {
            throw new BusinessRuleException("post.type-change", "A post cannot change its type");
        }
        String previousImage = post.getImageUrl();
        applyContent(post, post.getAuthor(), request, true);
        if (previousImage != null && !previousImage.equals(post.getImageUrl())) {
            deleteImageAfterCommit(previousImage);
        }
        return toResponse(post, authorId);
    }

    @Transactional
    public void delete(UUID authorId, UUID postId) {
        Post post = requireOwnPost(authorId, postId);
        if (post.getImageUrl() != null) {
            deleteImageAfterCommit(post.getImageUrl());
        }
        postRepository.delete(post);
        fonteService.revoke(authorId, FonteSource.POST, postId);
    }

    @Transactional(readOnly = true)
    public PostResponse get(UUID viewerId, UUID postId) {
        Post post = postRepository.findById(postId).orElseThrow(() -> new ResourceNotFoundException("Post not found"));
        if (!canSee(viewerId, post) || reportRepository.existsByPostIdAndReporterId(postId, viewerId)) {
            throw new ResourceNotFoundException("Post not found");
        }
        return toResponse(post, viewerId);
    }

    /**
     * Posts of one author the viewer may read, most recent first. An unknown or blocked account is
     * not found; a private account the viewer does not follow gives an empty page.
     */
    @Transactional(readOnly = true)
    public Page<PostResponse> byAuthor(UUID viewerId, String username, int page, int size) {
        User author = userRepository
                .findByDisplayNameIgnoreCase(username == null ? "" : username.trim())
                .filter(User::isProfileComplete)
                .filter(found -> found.getId().equals(viewerId) || !userBlockRepository.existsBetween(viewerId, found.getId()))
                .orElseThrow(() -> new ResourceNotFoundException("Profile not found"));
        Pageable pageable = PageRequest.of(
                Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE), Sort.by(Sort.Direction.DESC, "createdAt"));
        boolean self = author.getId().equals(viewerId);
        boolean follower = !self && isAcceptedFollower(viewerId, author.getId());
        if (!self && !follower && !author.isPublicProfile()) {
            return Page.empty(pageable);
        }
        List<UUID> excluded = new ArrayList<>(reportRepository.findPostIdsReportedBy(viewerId));
        if (excluded.isEmpty()) {
            excluded.add(NO_ID);
        }
        // A stranger reading a public profile only gets the PUBLIC posts.
        Page<Post> posts = self || follower
                ? postRepository.findByAuthorExcluding(author.getId(), excluded, pageable)
                : postRepository.findByAuthorAndVisibilityExcluding(
                        author.getId(), PostVisibility.PUBLIC, excluded, pageable);
        return posts.map(post -> toResponse(post, viewerId));
    }

    /**
     * Posts of the given authors created before {@code before}, most recent first (GYM-201, home
     * feed). The caller passes only the viewer and the accounts they follow (accepted), who may
     * read every post of theirs; posts the viewer reported are left out.
     */
    @Transactional(readOnly = true)
    public List<PostResponse> feedBefore(UUID viewerId, List<UUID> authorIds, java.time.Instant before, int limit) {
        List<UUID> excluded = new ArrayList<>(reportRepository.findPostIdsReportedBy(viewerId));
        if (excluded.isEmpty()) {
            excluded.add(NO_ID);
        }
        Pageable pageable = PageRequest.of(0, limit, Sort.by(Sort.Direction.DESC, "createdAt"));
        return postRepository.findFeedBefore(authorIds, before, excluded, pageable).stream()
                .map(post -> toResponse(post, viewerId))
                .toList();
    }

    /**
     * GYM-222: reposts by the given accounts (the viewer and the accounts they follow) made before
     * {@code before}, most recent first, each post once. Only what the viewer may still read: see
     * {@link PostRepostRepository#findFeedBefore}.
     */
    @Transactional(readOnly = true)
    public List<RepostedPost> repostsBefore(UUID viewerId, List<UUID> userIds, Instant before, int limit) {
        List<UUID> excluded = new ArrayList<>(reportRepository.findPostIdsReportedBy(viewerId));
        if (excluded.isEmpty()) {
            excluded.add(NO_ID);
        }
        List<UUID> hiddenAuthors = new ArrayList<>(userBlockRepository.findBlockedIds(viewerId));
        hiddenAuthors.addAll(userBlockRepository.findBlockerIds(viewerId));
        if (hiddenAuthors.isEmpty()) {
            hiddenAuthors.add(NO_ID);
        }
        List<PostRepost> reposts = repostRepository.findFeedBefore(
                userIds, before, PostVisibility.PUBLIC, excluded, hiddenAuthors, PageRequest.of(0, limit));
        if (reposts.isEmpty()) {
            return List.of();
        }
        // A plain map: a display name may be missing (toMap refuses null values).
        Map<UUID, String> names = new java.util.HashMap<>();
        userRepository
                .findAllById(reposts.stream().map(PostRepost::getUserId).collect(Collectors.toSet()))
                .forEach(user -> names.put(user.getId(), user.getDisplayName()));
        Map<UUID, Post> posts = postRepository
                .findAllById(reposts.stream().map(PostRepost::getPostId).collect(Collectors.toSet()))
                .stream()
                .collect(Collectors.toMap(Post::getId, post -> post));
        Set<UUID> seen = new HashSet<>();
        List<RepostedPost> result = new ArrayList<>();
        for (PostRepost repost : reposts) {
            Post post = posts.get(repost.getPostId());
            String reposter = names.get(repost.getUserId());
            if (post != null && reposter != null && seen.add(post.getId())) {
                result.add(new RepostedPost(toResponse(post, viewerId), reposter, repost.getCreatedAt()));
            }
        }
        return result;
    }

    /**
     * GYM-224: « À découvrir » on Home, notes and articles of accounts the viewer does not follow.
     * Only PUBLIC posts of public profiles, never the viewer's own, an account they follow or asked
     * to follow, one blocked either way, nor a post they reported. Ordered by id: the ids are
     * random, so the posts come mixed, in the same order from one page to the next.
     */
    @Transactional(readOnly = true)
    public Page<PostResponse> discover(UUID viewerId, int page, int size) {
        Pageable pageable = PageRequest.of(
                Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE), Sort.by(Sort.Direction.ASC, "id"));
        Set<UUID> excludedAuthors = new HashSet<>(userBlockRepository.findHiddenUserIds(viewerId));
        excludedAuthors.add(viewerId);
        followRepository.findByFollowerId(viewerId).forEach(follow -> excludedAuthors.add(follow.getFollowedId()));
        List<UUID> excludedPosts = new ArrayList<>(reportRepository.findPostIdsReportedBy(viewerId));
        if (excludedPosts.isEmpty()) {
            excludedPosts.add(NO_ID);
        }
        return postRepository
                .findDiscover(PostVisibility.PUBLIC, excludedAuthors, excludedPosts, pageable)
                .map(post -> toResponse(post, viewerId));
    }

    /** GYM-222: a repost in the home feed, {@code repostedBy} the reposter's user name. */
    public record RepostedPost(PostResponse post, String repostedBy, Instant at) {}

    /**
     * GYM-235: posts reposted by one account (Repartages tab of the profile), most recent repost
     * first. Same access as {@link #byAuthor} for the reposter: unknown or blocked is not found, a
     * private account the viewer does not follow gives an empty page. Each post is then read with
     * the rules of the feed reposts: still PUBLIC on a public profile, readable by the viewer, not
     * reported by them, and no block between the reposter and the author.
     */
    @Transactional(readOnly = true)
    public Page<PostResponse> repostedBy(UUID viewerId, String username, int page, int size) {
        User reposter = userRepository
                .findByDisplayNameIgnoreCase(username == null ? "" : username.trim())
                .filter(User::isProfileComplete)
                .filter(found -> found.getId().equals(viewerId) || !userBlockRepository.existsBetween(viewerId, found.getId()))
                .orElseThrow(() -> new ResourceNotFoundException("Profile not found"));
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        boolean self = reposter.getId().equals(viewerId);
        if (!self && !reposter.isPublicProfile() && !isAcceptedFollower(viewerId, reposter.getId())) {
            return Page.empty(pageable);
        }
        List<PostRepost> reposts = repostRepository.findByUserIdOrderByCreatedAtDesc(reposter.getId());
        if (reposts.isEmpty()) {
            return Page.empty(pageable);
        }
        Set<UUID> reported = new HashSet<>(reportRepository.findPostIdsReportedBy(viewerId));
        Map<UUID, Post> posts = postRepository
                .findAllById(reposts.stream().map(PostRepost::getPostId).collect(Collectors.toSet()))
                .stream()
                .collect(Collectors.toMap(Post::getId, post -> post));
        List<Post> readable = new ArrayList<>();
        for (PostRepost repost : reposts) {
            Post post = posts.get(repost.getPostId());
            if (post != null
                    && isRepostable(post)
                    && !reported.contains(post.getId())
                    && canSee(viewerId, post)
                    && !userBlockRepository.existsBetween(reposter.getId(), post.getAuthor().getId())) {
                readable.add(post);
            }
        }
        int from = (int) Math.min(pageable.getOffset(), readable.size());
        int to = Math.min(from + pageable.getPageSize(), readable.size());
        List<PostResponse> content = readable.subList(from, to).stream()
                .map(post -> toResponse(post, viewerId))
                .toList();
        return new PageImpl<>(content, pageable, readable.size());
    }

    /**
     * GYM-222: reposts someone else's post the viewer may read, only a PUBLIC post of a public
     * profile. Twice is still one repost.
     */
    @Transactional
    public RepostResponse repost(UUID viewerId, UUID postId) {
        Post post = requireReadablePost(viewerId, postId);
        if (post.getAuthor().getId().equals(viewerId)) {
            throw new BusinessRuleException("post.repost-own", "You cannot repost your own post");
        }
        if (!isRepostable(post)) {
            throw new BusinessRuleException("post.repost-not-public", "Only a public post of a public profile can be reposted");
        }
        if (!repostRepository.existsByPostIdAndUserId(postId, viewerId)) {
            repostRepository.save(new PostRepost(postId, viewerId));
        }
        return new RepostResponse(repostRepository.countByPostId(postId), true);
    }

    @Transactional
    public RepostResponse removeRepost(UUID viewerId, UUID postId) {
        requireReadablePost(viewerId, postId);
        repostRepository.deletePair(postId, viewerId);
        return new RepostResponse(repostRepository.countByPostId(postId), false);
    }

    @Transactional
    public void report(UUID viewerId, UUID postId, String reason) {
        Post post = postRepository.findById(postId).orElseThrow(() -> new ResourceNotFoundException("Post not found"));
        if (!canSee(viewerId, post)) {
            throw new ResourceNotFoundException("Post not found");
        }
        if (post.getAuthor().getId().equals(viewerId)) {
            throw new BusinessRuleException("post.report-own", "You cannot report your own post");
        }
        if (!reportRepository.existsByPostIdAndReporterId(postId, viewerId)) {
            String text = reason == null || reason.isBlank() ? null : reason.trim();
            reportRepository.save(new PostReport(postId, viewerId, text));
            log.warn("Post reported (moderation): post={} reports={}", postId, reportRepository.countByPostId(postId));
        }
    }

    /** Account deletion: the images of the user's posts live in the media store (GYM-202, RGPD). */
    @Transactional
    public void deleteImagesOf(UUID userId) {
        postRepository.findImageUrlsByAuthorId(userId).forEach(this::deleteImageAfterCommit);
    }

    boolean canSee(UUID viewerId, Post post) {
        UUID authorId = post.getAuthor().getId();
        if (authorId.equals(viewerId)) {
            return true;
        }
        if (userBlockRepository.existsBetween(viewerId, authorId)) {
            return false;
        }
        if (post.getVisibility() == PostVisibility.PUBLIC && post.getAuthor().isPublicProfile()) {
            return true;
        }
        return isAcceptedFollower(viewerId, authorId);
    }

    /** GYM-222: only a PUBLIC post of a public profile can be reposted (never a followers-only one). */
    static boolean isRepostable(Post post) {
        return post.getVisibility() == PostVisibility.PUBLIC && post.getAuthor().isPublicProfile();
    }

    private boolean isAcceptedFollower(UUID viewerId, UUID authorId) {
        return followRepository
                .findByFollowerIdAndFollowedId(viewerId, authorId)
                .filter(f -> f.getStatus() == FollowStatus.ACCEPTED)
                .isPresent();
    }

    private void applyContent(Post post, User author, PostRequest request, boolean edited) {
        // GYM-231: without a visibility, an edit keeps the current one and a new post takes the
        // author's default (PUBLIC for the accounts created from now on, while the profile is public).
        PostVisibility visibility = request.visibility() != null
                ? request.visibility()
                : edited && post.getVisibility() != null ? post.getVisibility() : author.effectiveDefaultPostVisibility();
        if (visibility == PostVisibility.PUBLIC && !author.isPublicProfile()) {
            throw new BusinessRuleException("post.public-needs-public-profile", "A public post needs a public profile");
        }
        String body = trimToNull(request.body());
        String title = trimToNull(request.title());
        String subtitle = trimToNull(request.subtitle());
        if (body == null) {
            throw new BusinessRuleException("post.body-required", "A post needs a text");
        }
        if (request.type() == PostType.NOTE) {
            if (title != null || subtitle != null) {
                throw new BusinessRuleException("post.note-title", "A note has no title");
            }
            if (body.length() > NOTE_MAX_LENGTH) {
                throw new BusinessRuleException("post.note-too-long", "A note is 500 characters at most");
            }
        } else {
            if (title == null) {
                throw new BusinessRuleException("post.title-required", "An article needs a title");
            }
            if (body.length() > ARTICLE_MAX_LENGTH) {
                throw new BusinessRuleException("post.article-too-long", "An article is 20000 characters at most");
            }
        }
        // Persist the canonical unsigned reference, never the signed URL the client echoes back (KAN-107).
        String image = MediaUrls.canonicalize(request.imageUrl());
        if (image != null && !image.equals(post.getImageUrl())) {
            requireValidImage(image);
        }
        post.setContent(title, subtitle, body, image, visibility, edited);
    }

    private void requireValidImage(String canonicalUrl) {
        String filename = MediaUrls.localFilename(canonicalUrl)
                .orElseThrow(() -> new BusinessRuleException("post.image-invalid", "The image must be a photo uploaded to GymIo"));
        String extension = filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        if (!IMAGE_EXTENSIONS.contains(extension)) {
            throw new BusinessRuleException("post.image-unsupported-type", "Unsupported image format: " + extension);
        }
        Optional<MediaStorageService.StoredMediaInfo> stored = mediaStorageService.describe(filename);
        if (stored.isEmpty()) {
            throw new BusinessRuleException("post.image-invalid", "The image file does not exist");
        }
        if (stored.get().sizeBytes() > IMAGE_MAX_BYTES) {
            throw new BusinessRuleException("post.image-too-large", "The image is larger than 5 MB");
        }
    }

    private Post requireOwnPost(UUID authorId, UUID postId) {
        return postRepository
                .findById(postId)
                .filter(post -> post.getAuthor().getId().equals(authorId))
                .orElseThrow(() -> new ResourceNotFoundException("Post not found"));
    }

    private void deleteImageAfterCommit(String imageUrl) {
        MediaUrls.localFilename(imageUrl).ifPresent(filename -> {
            Runnable delete = () -> mediaStorageService.delete(filename);
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        delete.run();
                    }
                });
            } else {
                delete.run();
            }
        });
    }

    static Integer readingMinutes(Post post) {
        if (post.getType() != PostType.ARTICLE) {
            return null;
        }
        String text = post.getBody().trim();
        int words = text.isEmpty() ? 0 : text.split("\\s+").length;
        return Math.max(1, (words + WORDS_PER_MINUTE - 1) / WORDS_PER_MINUTE);
    }

    PostResponse toResponse(Post post, UUID viewerId) {
        User author = post.getAuthor();
        return new PostResponse(
                post.getId(),
                post.getType(),
                author.getDisplayName(),
                author.getAvatarUrl(),
                post.getTitle(),
                post.getSubtitle(),
                post.getBody(),
                post.getImageUrl(),
                post.getVisibility(),
                post.getCreatedAt(),
                post.getUpdatedAt(),
                readingMinutes(post),
                author.getId().equals(viewerId),
                // GYM-220: a post has no id until saved (create answers with zero of each).
                post.getId() == null ? 0 : kudosRepository.countByPostId(post.getId()),
                post.getId() != null && kudosRepository.existsByPostIdAndUserId(post.getId(), viewerId),
                post.getId() == null ? 0 : commentRepository.countByPostId(post.getId()),
                // GYM-222: reposts, and whether the viewer may repost (someone else's public post).
                post.getId() == null ? 0 : repostRepository.countByPostId(post.getId()),
                post.getId() != null && repostRepository.existsByPostIdAndUserId(post.getId(), viewerId),
                !author.getId().equals(viewerId) && isRepostable(post),
                author.isDemoAccount());
    }

    /**
     * GYM-220: a post the viewer may read (same rule as {@link #get}), for its kudos and
     * comments. Unknown, hidden or reported by the viewer: not found.
     */
    Post requireReadablePost(UUID viewerId, UUID postId) {
        Post post = postRepository.findById(postId).orElseThrow(() -> new ResourceNotFoundException("Post not found"));
        if (!canSee(viewerId, post) || reportRepository.existsByPostIdAndReporterId(postId, viewerId)) {
            throw new ResourceNotFoundException("Post not found");
        }
        return post;
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
