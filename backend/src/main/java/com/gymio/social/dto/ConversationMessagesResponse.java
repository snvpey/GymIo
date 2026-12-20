package com.gymio.social.dto;

import java.util.List;
import java.util.function.UnaryOperator;

/** A conversation and its latest messages, oldest first (GYM-203). */
public record ConversationMessagesResponse(ConversationResponse conversation, List<MessageResponse> messages) {

    public ConversationMessagesResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new ConversationMessagesResponse(conversation.withAvatarUrl(mapper), messages);
    }
}
