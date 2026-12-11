package com.gymio.social.dto;

import com.gymio.social.ViewerRelation;
import java.util.List;
import java.util.function.UnaryOperator;

/**
 * A profile as other users see it (GYM-165). Without {@code contentVisible} (private profile, and
 * the viewer is not an accepted follower, GYM-166) it only carries {@code username} and
 * {@code avatarUrl}: the items are null. When visible, an item the user did not choose to show is
 * null too (absent, never 0). Weight and measurements have no field at all.
 */
public record PublicProfileResponse(
        String username,
        String avatarUrl,
        boolean publicProfile,
        boolean contentVisible,
        ViewerRelation relation,
        Long completedSessions,
        List<PublicRecordResponse> records,
        List<PublicMuscleResponse> musclesLast30Days) {

    public PublicProfileResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new PublicProfileResponse(
                username,
                mapper.apply(avatarUrl),
                publicProfile,
                contentVisible,
                relation,
                completedSessions,
                records,
                musclesLast30Days);
    }
}
