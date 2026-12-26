package com.gymio.session;

import java.util.UUID;

/** Published when a session is deleted (GYM-215: its Fonte is taken back), in the same transaction. */
public record SessionDeletedEvent(UUID userId, UUID sessionId) {}
