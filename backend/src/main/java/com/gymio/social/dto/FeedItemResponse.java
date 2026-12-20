package com.gymio.social.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * One shared session in the activity feed (GYM-167). Health data (weight, measurements) has no
 * field. {@code durationSeconds} and {@code externalVolumeKg} are null when unknown (never 0):
 * the volume only counts the external load, so it can never reveal the body weight. Kudos and
 * comment counts come with GYM-168; {@code mine} marks the viewer's own sessions.
 * {@code recordsBrokenCodes} (GYM-190) holds the exercise codes of {@code recordsBroken}, in the
 * same order, null for an exercise without code, so the app can translate the names.
 * {@code photoUrl} (GYM-208): the photo taken at the end of the session, null when there is none;
 * the feed only lists shared sessions, so it is only seen when the owner shared the session.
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
        List<String> recordsBrokenCodes,
        List<String> muscleCodes,
        long kudosCount,
        boolean viewerGaveKudos,
        long commentsCount,
        boolean mine,
        String photoUrl) {

    /** Signs the avatar and the session photo (the name predates the photo). */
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
                recordsBrokenCodes,
                muscleCodes,
                kudosCount,
                viewerGaveKudos,
                commentsCount,
                mine,
                photoUrl == null ? null : mapper.apply(photoUrl));
    }
}
