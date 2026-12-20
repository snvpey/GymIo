package com.gymio.social;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.social.dto.CommentResponse;
import com.gymio.social.dto.KudosResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * « Bravo », comments and comment reports on notes and articles (GYM-220), with the rules of the
 * session ones (GYM-168): whoever may read the post (same visibility as the post itself, never
 * two accounts that blocked each other), anything else answers 404. A reported comment disappears
 * for its reporter at once, blocking the author hides all of their comments, and from
 * {@link ModerationProperties#hideThreshold()} reports a comment is hidden for everyone but its
 * author. Rows cascade with the post, the comment or the account. No health data is involved.
 */
@Service
public class PostInteractionService {

    private static final Logger log = LoggerFactory.getLogger(PostInteractionService.class);

    private final PostService postService;
    private final UserBlockRepository userBlockRepository;
    private final PostKudosRepository kudosRepository;
    private final PostCommentRepository commentRepository;
    private final PostCommentReportRepository reportRepository;
    private final UserRepository userRepository;
    private final ModerationService moderationService;
    private final ModerationProperties moderationProperties;

    public PostInteractionService(
            PostService postService,
            UserBlockRepository userBlockRepository,
            PostKudosRepository kudosRepository,
            PostCommentRepository commentRepository,
            PostCommentReportRepository reportRepository,
            UserRepository userRepository,
            ModerationService moderationService,
            ModerationProperties moderationProperties) {
        this.postService = postService;
        this.userBlockRepository = userBlockRepository;
        this.kudosRepository = kudosRepository;
        this.commentRepository = commentRepository;
        this.reportRepository = reportRepository;
        this.userRepository = userRepository;
        this.moderationService = moderationService;
        this.moderationProperties = moderationProperties;
    }

    @Transactional
    public KudosResponse giveKudos(UUID viewerId, UUID postId) {
        postService.requireReadablePost(viewerId, postId);
        if (!kudosRepository.existsByPostIdAndUserId(postId, viewerId)) {
            kudosRepository.save(new PostKudos(postId, viewerId));
        }
        return new KudosResponse(kudosRepository.countByPostId(postId), true);
    }

    @Transactional
    public KudosResponse removeKudos(UUID viewerId, UUID postId) {
        postService.requireReadablePost(viewerId, postId);
        kudosRepository.deletePair(postId, viewerId);
        return new KudosResponse(kudosRepository.countByPostId(postId), false);
    }

    /** Oldest first. Comments of blocked accounts and comments the viewer reported are left out. */
    @Transactional(readOnly = true)
    public List<CommentResponse> comments(UUID viewerId, UUID postId) {
        Post post = postService.requireReadablePost(viewerId, postId);
        Set<UUID> hiddenAuthors = new HashSet<>(userBlockRepository.findHiddenUserIds(viewerId));
        Set<UUID> reported = new HashSet<>(reportRepository.findCommentIdsReportedBy(viewerId));
        List<PostComment> all = commentRepository.findByPostIdOrderByCreatedAtAsc(postId);
        Set<UUID> heldForReview = all.isEmpty()
                ? Set.of()
                : new HashSet<>(reportRepository.findCommentIdsWithAtLeast(
                        all.stream().map(PostComment::getId).toList(), moderationProperties.hideThreshold()));
        List<PostComment> comments = all.stream()
                .filter(c -> !hiddenAuthors.contains(c.getAuthorId()) && !reported.contains(c.getId()))
                .filter(c -> !heldForReview.contains(c.getId()) || c.getAuthorId().equals(viewerId))
                .toList();
        Map<UUID, User> authors = userRepository
                .findAllById(comments.stream().map(PostComment::getAuthorId).distinct().toList())
                .stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        UUID ownerId = post.getAuthor().getId();
        return comments.stream()
                .filter(c -> authors.containsKey(c.getAuthorId()))
                .map(c -> toResponse(c, authors.get(c.getAuthorId()), viewerId, ownerId))
                .toList();
    }

    @Transactional
    public CommentResponse addComment(UUID viewerId, UUID postId, String body) {
        Post post = postService.requireReadablePost(viewerId, postId);
        String text = body == null ? "" : body.trim();
        if (text.isEmpty() || text.length() > PostComment.MAX_LENGTH) {
            throw new BusinessRuleException("social.comment-invalid", "A comment has 1 to 500 characters");
        }
        PostComment saved = commentRepository.save(new PostComment(postId, viewerId, text));
        User author = userRepository.findById(viewerId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return toResponse(saved, author, viewerId, post.getAuthor().getId());
    }

    /** The author of the comment or the author of the post may delete it. */
    @Transactional
    public void deleteComment(UUID viewerId, UUID postId, UUID commentId) {
        Post post = postService.requireReadablePost(viewerId, postId);
        PostComment comment = requireComment(postId, commentId);
        boolean allowed = comment.getAuthorId().equals(viewerId) || post.getAuthor().getId().equals(viewerId);
        if (!allowed) {
            throw new BusinessRuleException("social.comment-forbidden", "Only the author or the post author can delete it");
        }
        commentRepository.delete(comment);
    }

    @Transactional
    public void reportComment(UUID viewerId, UUID postId, UUID commentId, String reason) {
        postService.requireReadablePost(viewerId, postId);
        PostComment comment = requireComment(postId, commentId);
        if (comment.getAuthorId().equals(viewerId)) {
            throw new BusinessRuleException("social.report-own", "You cannot report your own comment");
        }
        if (!reportRepository.existsByCommentIdAndReporterId(commentId, viewerId)) {
            String text = reason == null || reason.isBlank() ? null : reason.trim();
            reportRepository.save(new PostCommentReport(commentId, viewerId, text));
            long reportsCount = reportRepository.countByCommentId(commentId);
            log.warn("Post comment reported (moderation): comment={} post={} reports={}", commentId, postId, reportsCount);
            moderationService.alertNewPostCommentReport(comment, reportsCount);
        }
    }

    private PostComment requireComment(UUID postId, UUID commentId) {
        return commentRepository
                .findById(commentId)
                .filter(c -> c.getPostId().equals(postId))
                .orElseThrow(() -> new ResourceNotFoundException("Comment not found"));
    }

    private static CommentResponse toResponse(PostComment comment, User author, UUID viewerId, UUID ownerId) {
        boolean mine = comment.getAuthorId().equals(viewerId);
        return new CommentResponse(
                comment.getId(),
                author.getDisplayName(),
                author.getAvatarUrl(),
                comment.getBody(),
                comment.getCreatedAt(),
                mine || ownerId.equals(viewerId),
                mine);
    }
}
