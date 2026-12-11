package com.gymio.social;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Moderation of comments (GYM-179). {@code alertEmail}: where a new report is announced (empty: log
 * only). {@code hideThreshold}: from this many distinct reports, a comment is hidden for everyone
 * but its author until an admin looks at it.
 */
@ConfigurationProperties(prefix = "gymio.moderation")
public record ModerationProperties(String alertEmail, Integer hideThreshold) {

    public static final int DEFAULT_HIDE_THRESHOLD = 3;

    public ModerationProperties {
        alertEmail = alertEmail == null ? "" : alertEmail.trim();
        hideThreshold = hideThreshold == null || hideThreshold < 1 ? DEFAULT_HIDE_THRESHOLD : hideThreshold;
    }
}
