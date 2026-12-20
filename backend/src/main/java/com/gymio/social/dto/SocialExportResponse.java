package com.gymio.social.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Social part of the personal data export (GYM-178, RGPD art. 15 and 20): public profile
 * settings, follows both ways, pending requests, blocks, shared sessions, kudos given, comments
 * written and reports sent. Other people appear by user name only. {@code profileReports}
 * (GYM-210, export format 5) lists the profiles the user reported.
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
        List<ProfileReportEntry> profileReports) {

    /** {@code since}: acceptance date for a follow, request or block date otherwise. */
    public record Relation(String username, Instant since) {}

    public record Comment(UUID id, UUID sessionId, String body, Instant createdAt) {}

    public record Report(UUID commentId, String reason, Instant createdAt) {}

    /** {@code username} is null when the reported account no longer has a name to show. */
    public record ProfileReportEntry(String username, String reason, Instant createdAt) {}
}
