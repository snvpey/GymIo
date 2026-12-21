package com.gymio.social.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * Social part of the personal data export (GYM-178, RGPD art. 15 and 20): public profile
 * settings, follows both ways, pending requests, blocks, shared sessions, kudos given, comments
 * written and reports sent. Other people appear by user name only. {@code profileReports}
 * (GYM-210, export format 5) lists the profiles the user reported. {@code posts} and
 * {@code postReports} (GYM-202, export format 6): the notes and articles written and the posts
 * reported. {@code kudosGivenPostIds}, {@code postComments} and {@code postCommentReports}
 * (GYM-220, export format 9): the « Bravo » given to posts, the comments written on posts and the
 * post comments reported. {@code messages} and {@code messageReports} (GYM-203, export format 10):
 * every private message of the user's conversations, sent or received, with the other account's
 * user name, and the messages reported. {@code reposts} (GYM-222, export format 11): the posts the
 * user reposted.
 */
public record SocialExportResponse(
        PublicProfileSettingsResponse settings,
        List<Relation> following,
        List<Relation> followers,
        List<Relation> requestsSent,
        List<Relation> requestsReceived,
        List<Relation> blocked,
        List<UUID> sharedSessionIds,
        List<UUID> kudosGivenSessionIds,
        List<Comment> comments,
        List<Report> commentReports,
        List<ProfileReportEntry> profileReports,
        List<ExportedPost> posts,
        List<PostReportEntry> postReports,
        List<UUID> kudosGivenPostIds,
        List<PostCommentEntry> postComments,
        List<Report> postCommentReports,
        List<ExportedMessage> messages,
        List<MessageReportEntry> messageReports,
        List<RepostEntry> reposts) {

    /** Copy with the post image URLs mapped, used to sign them on the way out (KAN-107). */
    public SocialExportResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new SocialExportResponse(
                settings,
                following,
                followers,
                requestsSent,
                requestsReceived,
                blocked,
                sharedSessionIds,
                kudosGivenSessionIds,
                comments,
                commentReports,
                profileReports,
                posts.stream().map(post -> post.withImageUrl(mapper.apply(post.imageUrl()))).toList(),
                postReports,
                kudosGivenPostIds,
                postComments,
                postCommentReports,
                messages,
                messageReports,
                reposts);
    }

    /** {@code since}: acceptance date for a follow, request or block date otherwise. */
    public record Relation(String username, Instant since) {}

    public record Comment(UUID id, UUID sessionId, String body, Instant createdAt) {}

    public record Report(UUID commentId, String reason, Instant createdAt) {}

    /** {@code username} is null when the reported account no longer has a name to show. */
    public record ProfileReportEntry(String username, String reason, Instant createdAt) {}

    public record ExportedPost(
            UUID id,
            String type,
            String title,
            String subtitle,
            String body,
            String imageUrl,
            String visibility,
            Instant createdAt,
            Instant updatedAt) {

        ExportedPost withImageUrl(String url) {
            return new ExportedPost(id, type, title, subtitle, body, url, visibility, createdAt, updatedAt);
        }
    }

    public record PostReportEntry(UUID postId, String reason, Instant createdAt) {}

    public record PostCommentEntry(UUID id, UUID postId, String body, Instant createdAt) {}

    /** {@code withUsername}: the other participant, null when the account no longer has a name. */
    public record ExportedMessage(UUID id, String withUsername, boolean sentByMe, String body, Instant createdAt) {}

    public record MessageReportEntry(UUID messageId, String reason, Instant createdAt) {}

    public record RepostEntry(UUID postId, Instant createdAt) {}
}
