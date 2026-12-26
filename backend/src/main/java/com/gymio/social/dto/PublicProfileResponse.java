package com.gymio.social.dto;

import com.gymio.social.ViewerRelation;
import java.util.List;
import java.util.function.UnaryOperator;

/**
 * A profile as other users see it (GYM-165). Without {@code contentVisible} (private profile, and
 * the viewer is not an accepted follower, GYM-166) it only carries {@code username} and
 * {@code avatarUrl}: the items are null. When visible, an item the user did not choose to show is
 * null too (absent, never 0). Weight and measurements have no field at all.
 *
 * <p>GYM-210 adds the follower and follow counts, the {@code evolution} of the last 12 weeks
 * (sessions and duration) and the unlocked {@code badges}, both only when the owner shows their
 * sessions, all null while the content is locked.
 *
 * <p>GYM-218 adds the {@code bio}, null when not written or while the content is locked.
 *
 * <p>GYM-235 adds {@code kudosReceived}, the « Bravo » received on sessions and posts, only when
 * the owner shows their sessions (like the badges), null otherwise and while the content is locked.
 *
 * <p>GYM-233 adds {@code demo}: a GymIo demo account, shown with the « Compte GymIo » badge, even
 * while the content is locked.
 *
 * <p>GYM-215 adds {@code fonte}, the Fonte total of the account, null while the content is locked.
 */
public record PublicProfileResponse(
        String username,
        String avatarUrl,
        boolean publicProfile,
        boolean contentVisible,
        ViewerRelation relation,
        Long completedSessions,
        List<PublicRecordResponse> records,
        List<PublicMuscleResponse> musclesLast30Days,
        Long followers,
        Long following,
        List<PublicWeekResponse> evolution,
        List<PublicBadgeResponse> badges,
        String bio,
        Long kudosReceived,
        boolean demo,
        Long fonte) {

    /** What a locked profile shows: user name and avatar only. */
    public static PublicProfileResponse locked(
            String username, String avatarUrl, boolean publicProfile, ViewerRelation relation, boolean demo) {
        return new PublicProfileResponse(
                username, avatarUrl, publicProfile, false, relation, null, null, null, null, null, null, null, null, null,
                demo, null);
    }

    public PublicProfileResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new PublicProfileResponse(
                username,
                mapper.apply(avatarUrl),
                publicProfile,
                contentVisible,
                relation,
                completedSessions,
                records,
                musclesLast30Days,
                followers,
                following,
                evolution,
                badges,
                bio,
                kudosReceived,
                demo,
                fonte);
    }
}
