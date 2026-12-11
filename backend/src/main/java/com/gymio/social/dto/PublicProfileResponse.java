package com.gymio.social.dto;

import java.util.List;
import java.util.function.UnaryOperator;

/**
 * A profile as other users see it (GYM-165). A private profile only carries {@code username} and
 * {@code avatarUrl}: the other fields are null. On a public profile, an item the user did not
 * choose to show is null too (absent, never 0). Weight and measurements have no field at all.
 */
public record PublicProfileResponse(
        String username,
        String avatarUrl,
        boolean publicProfile,
        Long completedSessions,
        List<PublicRecordResponse> records,
        List<PublicMuscleResponse> musclesLast30Days) {

    public PublicProfileResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new PublicProfileResponse(
                username, mapper.apply(avatarUrl), publicProfile, completedSessions, records, musclesLast30Days);
    }
}
