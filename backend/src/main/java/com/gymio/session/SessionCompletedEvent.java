package com.gymio.session;

import java.util.UUID;

/**
 * Published when a session moves to COMPLETED. Lets other modules (e.g. the AI training dataset,
 * KAN-77) react without the session module depending on them.
 */
public record SessionCompletedEvent(UUID userId, UUID sessionId) {}
