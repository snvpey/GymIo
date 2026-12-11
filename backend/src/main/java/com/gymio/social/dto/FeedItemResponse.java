package com.gymio.social.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * One shared session in the activity feed (GYM-167). Health data (weight, measurements) has no
 * field. {@code durationSeconds} and {@code externalVolumeKg} are null when unknown (never 0):
 * the volume only counts the external load, so it can never reveal the body weight.
 */
public record FeedItemResponse(
        UUID sessionId,
        String username,
        String avatarUrl,
        String workoutName,
        Instant startedAt,
        Instant endedAt,
        Long durationSeconds,
        int setsCount,
        BigDecimal externalVolumeKg,
        List<String> recordsBroken,
        List<String> muscleCodes) {

    public FeedItemResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new FeedItemResponse(
                sessionId,
                username,
                mapper.apply(avatarUrl),
                workoutName,
                startedAt,
                endedAt,
                durationSeconds,
                setsCount,
                externalVolumeKg,
                recordsBroken,
                muscleCodes);
    }
}
