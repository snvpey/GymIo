package com.gymio.social.dto;

import java.time.Instant;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * A conversation as one participant sees it (GYM-203): the other account, the last message (null
 * before the first one), the unread count and whether a message can be sent now (both accounts
 * still follow each other).
 */
public record ConversationResponse(
        UUID id,
        String username,
        String avatarUrl,
        String lastMessage,
        Instant lastMessageAt,
        boolean lastMessageMine,
        long unreadCount,
        boolean canSend) {

    public ConversationResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new ConversationResponse(
                id, username, mapper.apply(avatarUrl), lastMessage, lastMessageAt, lastMessageMine, unreadCount, canSend);
    }
}
