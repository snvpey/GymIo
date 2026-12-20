package com.gymio.social;

import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.notification.EmailMessage;
import com.gymio.notification.EmailSender;
import com.gymio.social.dto.ReportedCommentResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

/**
 * Review of reported comments (GYM-179), for the App Store rule on user-generated content: an
 * alert when a comment is reported, a list for the admin, and two decisions (delete the comment,
 * or dismiss its reports). The alert carries the comment only: no health data, no e-mail address.
 */
@Service
public class ModerationService {

    private static final Logger log = LoggerFactory.getLogger(ModerationService.class);

    private final CommentReportRepository reportRepository;
    private final SessionCommentRepository commentRepository;
    private final UserRepository userRepository;
    private final EmailSender emailSender;
    private final ModerationProperties properties;

    public ModerationService(
            CommentReportRepository reportRepository,
            SessionCommentRepository commentRepository,
            UserRepository userRepository,
            EmailSender emailSender,
            ModerationProperties properties) {
        this.reportRepository = reportRepository;
        this.commentRepository = commentRepository;
        this.userRepository = userRepository;
        this.emailSender = emailSender;
        this.properties = properties;
    }

    /** Announces a new report. Never fails the report itself: a lost alert is only logged. */
    public void alertNewReport(SessionComment comment, long reportsCount) {
        if (properties.alertEmail().isEmpty()) {
            return;
        }
        String body = comment.getBody();
        String text = "Un commentaire a été signalé (" + reportsCount + " signalement(s)).\n\n"
                + "Commentaire " + comment.getId() + " sur la séance " + comment.getSessionId() + " :\n" + body + "\n\n"
                + "À traiter avec GET /api/admin/comment-reports.";
        String html = "<p>Un commentaire a été signalé (" + reportsCount + " signalement(s)).</p>"
                + "<p>Commentaire " + comment.getId() + " sur la séance " + comment.getSessionId() + " :</p>"
                + "<blockquote>" + HtmlUtils.htmlEscape(body) + "</blockquote>"
                + "<p>À traiter avec GET /api/admin/comment-reports.</p>";
        try {
            emailSender.send(new EmailMessage(properties.alertEmail(), "GymIo : commentaire signalé", html, text));
        } catch (RuntimeException e) {
            log.warn("Moderation alert not sent for comment {}", comment.getId(), e);
        }
    }

    /** GYM-220: same alert for a comment written on a note or an article. */
    public void alertNewPostCommentReport(PostComment comment, long reportsCount) {
        if (properties.alertEmail().isEmpty()) {
            return;
        }
        String body = comment.getBody();
        String text = "Un commentaire de post a été signalé (" + reportsCount + " signalement(s)).\n\n"
                + "Commentaire " + comment.getId() + " sur le post " + comment.getPostId() + " :\n" + body;
        String html = "<p>Un commentaire de post a été signalé (" + reportsCount + " signalement(s)).</p>"
                + "<p>Commentaire " + comment.getId() + " sur le post " + comment.getPostId() + " :</p>"
                + "<blockquote>" + HtmlUtils.htmlEscape(body) + "</blockquote>";
        try {
            emailSender.send(new EmailMessage(properties.alertEmail(), "GymIo : commentaire de post signalé", html, text));
        } catch (RuntimeException e) {
            log.warn("Moderation alert not sent for post comment {}", comment.getId(), e);
        }
    }

    /** Reported comments, the most recently reported first. */
    @Transactional(readOnly = true)
    public List<ReportedCommentResponse> reportedComments() {
        Map<UUID, List<CommentReport>> reportsByComment = reportRepository.findAllByOrderByCreatedAtDesc().stream()
                .collect(Collectors.groupingBy(CommentReport::getCommentId, LinkedHashMap::new, Collectors.toList()));
        Map<UUID, SessionComment> comments = commentRepository.findAllById(reportsByComment.keySet()).stream()
                .collect(Collectors.toMap(SessionComment::getId, Function.identity()));
        Map<UUID, User> authors = userRepository
                .findAllById(comments.values().stream().map(SessionComment::getAuthorId).distinct().toList())
                .stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        return reportsByComment.entrySet().stream()
                .filter(entry -> comments.containsKey(entry.getKey()))
                .map(entry -> {
                    SessionComment comment = comments.get(entry.getKey());
                    List<CommentReport> reports = entry.getValue();
                    User author = authors.get(comment.getAuthorId());
                    return new ReportedCommentResponse(
                            comment.getId(),
                            comment.getSessionId(),
                            author == null ? null : author.getDisplayName(),
                            comment.getBody(),
                            comment.getCreatedAt(),
                            reports.size(),
                            reports.stream().map(CommentReport::getReason).filter(Objects::nonNull).toList(),
                            reports.stream().map(CommentReport::getCreatedAt).max(Comparator.naturalOrder()).orElse(Instant.EPOCH));
                })
                .toList();
    }

    /** The comment breaks the rules: it is deleted, with its reports (cascade). */
    @Transactional
    public void deleteComment(UUID commentId) {
        SessionComment comment = commentRepository
                .findById(commentId)
                .orElseThrow(() -> new ResourceNotFoundException("Comment not found"));
        commentRepository.delete(comment);
        log.info("Moderation: comment {} deleted by an admin", commentId);
    }

    /** The comment is fine: its reports are dropped, so it is visible again for everyone. */
    @Transactional
    public void dismissReports(UUID commentId) {
        if (!commentRepository.existsById(commentId)) {
            throw new ResourceNotFoundException("Comment not found");
        }
        reportRepository.deleteByCommentId(commentId);
        log.info("Moderation: reports on comment {} dismissed by an admin", commentId);
    }
}
