package com.gymio.social;

import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.session.WorkoutSession;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.social.dto.CommentResponse;
import com.gymio.social.dto.KudosResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Kudos, comments and comment reports on a shared session (GYM-168). Who may see a session here is
 * who sees it in the feed: its owner and the owner's accepted followers, never two accounts that
 * blocked each other. Anything else answers 404, as if the session did not exist.
 *
 * <p>Minimal moderation for the App Store rule on user-generated content: a report is stored and
 * logged, and the reported comment disappears for the reporter at once; blocking the author hides
 * all of their comments. Reviewing the reports is a follow-up.
 */
@Service
public class SessionInteractionService {

    private static final Logger log = LoggerFactory.getLogger(SessionInteractionService.class);

    private final WorkoutSessionRepository workoutSessionRepository;
    private final FollowRepository followRepository;
    private final UserBlockRepository userBlockRepository;
    private final SessionKudosRepository kudosRepository;
    private final SessionCommentRepository commentRepository;
    private final CommentReportRepository reportRepository;
    private final UserRepository userRepository;

    public SessionInteractionService(
            WorkoutSessionRepository workoutSessionRepository,
            FollowRepository followRepository,
            UserBlockRepository userBlockRepository,
            SessionKudosRepository kudosRepository,
            SessionCommentRepository commentRepository,
            CommentReportRepository reportRepository,
            UserRepository userRepository) {
        this.workoutSessionRepository = workoutSessionRepository;
        this.followRepository = followRepository;
        this.userBlockRepository = userBlockRepository;
        this.kudosRepository = kudosRepository;
        this.commentRepository = commentRepository;
        this.reportRepository = reportRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public KudosResponse giveKudos(UUID viewerId, UUID sessionId) {
        requireVisibleSession(viewerId, sessionId);
        if (!kudosRepository.existsBySessionIdAndUserId(sessionId, viewerId)) {
            kudosRepository.save(new SessionKudos(sessionId, viewerId));
        }
        return new KudosResponse(kudosRepository.countBySessionId(sessionId), true);
    }

    @Transactional
    public KudosResponse removeKudos(UUID viewerId, UUID sessionId) {
        requireVisibleSession(viewerId, sessionId);
        kudosRepository.deletePair(sessionId, viewerId);
        return new KudosResponse(kudosRepository.countBySessionId(sessionId), false);
    }

    /** Oldest first. Comments of blocked accounts and comments the viewer reported are left out. */
    @Transactional(readOnly = true)
    public List<CommentResponse> comments(UUID viewerId, UUID sessionId) {
        WorkoutSession session = requireVisibleSession(viewerId, sessionId);
        java.util.Set<UUID> hiddenAuthors = new HashSet<>(userBlockRepository.findHiddenUserIds(viewerId));
        java.util.Set<UUID> reported = new HashSet<>(reportRepository.findCommentIdsReportedBy(viewerId));
        List<SessionComment> comments = commentRepository.findBySessionIdOrderByCreatedAtAsc(sessionId).stream()
                .filter(c -> !hiddenAuthors.contains(c.getAuthorId()) && !reported.contains(c.getId()))
                .toList();
        Map<UUID, User> authors = userRepository
                .findAllById(comments.stream().map(SessionComment::getAuthorId).distinct().toList())
                .stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        UUID ownerId = session.getUser().getId();
        return comments.stream()
                .filter(c -> authors.containsKey(c.getAuthorId()))
                .map(c -> toResponse(c, authors.get(c.getAuthorId()), viewerId, ownerId))
                .toList();
    }

    @Transactional
    public CommentResponse addComment(UUID viewerId, UUID sessionId, String body) {
        WorkoutSession session = requireVisibleSession(viewerId, sessionId);
        String text = body == null ? "" : body.trim();
        if (text.isEmpty() || text.length() > SessionComment.MAX_LENGTH) {
            throw new BusinessRuleException("social.comment-invalid", "A comment has 1 to 500 characters");
        }
        SessionComment saved = commentRepository.save(new SessionComment(sessionId, viewerId, text));
        User author = userRepository.findById(viewerId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return toResponse(saved, author, viewerId, session.getUser().getId());
    }

    /** The author of the comment or the owner of the session may delete it. */
    @Transactional
    public void deleteComment(UUID viewerId, UUID sessionId, UUID commentId) {
        WorkoutSession session = requireVisibleSession(viewerId, sessionId);
        SessionComment comment = requireComment(sessionId, commentId);
        boolean allowed = comment.getAuthorId().equals(viewerId) || session.getUser().getId().equals(viewerId);
        if (!allowed) {
            throw new BusinessRuleException("social.comment-forbidden", "Only the author or the session owner can delete it");
        }
        commentRepository.delete(comment);
    }

    @Transactional
    public void reportComment(UUID viewerId, UUID sessionId, UUID commentId, String reason) {
        requireVisibleSession(viewerId, sessionId);
        SessionComment comment = requireComment(sessionId, commentId);
        if (comment.getAuthorId().equals(viewerId)) {
            throw new BusinessRuleException("social.report-own", "You cannot report your own comment");
        }
        if (!reportRepository.existsByCommentIdAndReporterId(commentId, viewerId)) {
            String text = reason == null || reason.isBlank() ? null : reason.trim();
            reportRepository.save(new CommentReport(commentId, viewerId, text));
            log.warn("Comment reported (GYM-168 moderation): comment={} session={}", commentId, sessionId);
        }
    }

    /** Owner, or accepted follower of the owner, and no block either way. Else 404. */
    private WorkoutSession requireVisibleSession(UUID viewerId, UUID sessionId) {
        WorkoutSession session = workoutSessionRepository
                .findById(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Session not found"));
        UUID ownerId = session.getUser().getId();
        if (ownerId.equals(viewerId)) {
            return session;
        }
        boolean visible = session.getStatus() == SessionStatus.COMPLETED
                && session.isShared()
                && !userBlockRepository.existsBetween(viewerId, ownerId)
                && followRepository
                        .findByFollowerIdAndFollowedId(viewerId, ownerId)
                        .filter(f -> f.getStatus() == FollowStatus.ACCEPTED)
                        .isPresent();
        if (!visible) {
            throw new ResourceNotFoundException("Session not found");
        }
        return session;
    }

    private SessionComment requireComment(UUID sessionId, UUID commentId) {
        return commentRepository
                .findById(commentId)
                .filter(c -> c.getSessionId().equals(sessionId))
                .orElseThrow(() -> new ResourceNotFoundException("Comment not found"));
    }

    private static CommentResponse toResponse(SessionComment comment, User author, UUID viewerId, UUID ownerId) {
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
