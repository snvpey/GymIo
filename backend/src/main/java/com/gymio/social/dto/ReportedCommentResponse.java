package com.gymio.social.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** A reported comment for the admin review (GYM-179): the comment, its author and its reports. */
public record ReportedCommentResponse(
        UUID commentId,
        UUID sessionId,
        String authorUsername,
        String body,
        Instant commentedAt,
        long reportsCount,
        List<String> reasons,
        Instant lastReportedAt) {}
