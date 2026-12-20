package com.gymio.social.dto;

import java.time.Instant;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * One in-app notification (GYM-200). {@code type}: FOLLOWED (someone follows you), FOLLOW_REQUEST
 * (request waiting for an answer), KUDOS or COMMENT (on one of your shared sessions,
 * {@code sessionId} filled; {@code excerpt}: start of the comment). {@code unread}: arrived after
 * the list was last opened.
 */
public record ActivityNotificationResponse(
        String type,
        String actorUsername,
        String actorAvatarUrl,
        Instant at,
        UUID sessionId,
        String excerpt,
        boolean unread) {

    public ActivityNotificationResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new ActivityNotificationResponse(type, actorUsername, mapper.apply(actorAvatarUrl), at, sessionId, excerpt, unread);
    }
}
