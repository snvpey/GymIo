package com.gymio.social.dto;

import com.gymio.social.PostType;
import com.gymio.social.PostVisibility;
import java.time.Instant;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * A post as the viewer sees it (GYM-202). {@code updatedAt} is null when never edited,
 * {@code readingMinutes} is null for a note. {@code mine}: the viewer wrote it (edit and delete
 * instead of report and block).
 */
public record PostResponse(
        UUID id,
        PostType type,
        String authorUsername,
        String authorAvatarUrl,
        String title,
        String subtitle,
        String body,
        String imageUrl,
        PostVisibility visibility,
        Instant createdAt,
        Instant updatedAt,
        Integer readingMinutes,
        boolean mine) {

    public PostResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new PostResponse(
                id,
                type,
                authorUsername,
                mapper.apply(authorAvatarUrl),
                title,
                subtitle,
                body,
                mapper.apply(imageUrl),
                visibility,
                createdAt,
                updatedAt,
                readingMinutes,
                mine);
    }
}
