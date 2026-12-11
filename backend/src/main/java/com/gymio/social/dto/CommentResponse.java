package com.gymio.social.dto;

import java.time.Instant;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * A comment as the viewer sees it (GYM-168). {@code canDelete}: the viewer wrote it or owns the
 * session. {@code mine}: the viewer wrote it (no "report" on one's own comment).
 */
public record CommentResponse(
        UUID id, String authorUsername, String authorAvatarUrl, String body, Instant createdAt, boolean canDelete, boolean mine) {

    public CommentResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new CommentResponse(id, authorUsername, mapper.apply(authorAvatarUrl), body, createdAt, canDelete, mine);
    }
}
