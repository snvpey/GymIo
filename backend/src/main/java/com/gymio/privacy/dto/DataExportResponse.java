package com.gymio.privacy.dto;

import com.gymio.constraint.BodyArea;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.fonte.dto.FonteEntryResponse;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.SessionSummaryResponse;
import com.gymio.social.dto.SocialExportResponse;
import com.gymio.user.dto.BodyMeasurementResponse;
import com.gymio.user.dto.SessionGoalsResponse;
import com.gymio.user.dto.UserProfileResponse;
import com.gymio.workout.dto.WorkoutSummaryResponse;
import java.time.Instant;
import java.util.List;
import java.util.function.UnaryOperator;

/**
 * Personal data export (RGPD art. 15 and 20).
 *
 * <p>formatVersion 2 (KAN-109) adds {@code sessionDetails} (exercises and sets of every session),
 * {@code customExercises} and {@code media}. {@code sessions} keeps the version 1 summaries.
 * No subscription data exists on this branch (the subscription module lives on {@code v2}), so
 * the export has no subscription section yet.
 *
 * <p>formatVersion 3 (GYM-178) adds {@code social}: public profile settings, follows, requests,
 * blocks, shared sessions, kudos given, comments written and reports sent.
 *
 * <p>formatVersion 4 (GYM-212) adds {@code goals}: sessions per week, month and year, null when
 * not set.
 *
 * <p>formatVersion 5 (GYM-210) adds {@code social.profileReports}: the profiles the user reported.
 *
 * <p>formatVersion 6 (GYM-202) adds {@code social.posts} and {@code social.postReports}: the notes
 * and articles written (image URLs signed like the other media) and the posts reported.
 *
 * <p>formatVersion 7 (GYM-208) adds {@code sessionDetails[].photoUrl}, the photo taken at the end
 * of a session (signed), and lists those photos in {@code media} with the usage SESSION_PHOTO.
 *
 * <p>formatVersion 8 (GYM-218) adds {@code profile.bio}, the short public text of the profile.
 *
 * <p>formatVersion 9 (GYM-220) adds {@code social.kudosGivenPostIds}, {@code social.postComments}
 * and {@code social.postCommentReports}: « Bravo », comments and comment reports on posts.
 *
 * <p>formatVersion 10 (GYM-203) adds {@code social.messages} and {@code social.messageReports}: the
 * private messages of the user's conversations and the messages reported.
 *
 * <p>formatVersion 11 (GYM-222) adds {@code social.reposts}: the notes and articles the user reposted.
 *
 * <p>formatVersion 12 (GYM-231) adds {@code social.settings.defaultPostVisibility}: the visibility
 * of a new note or article.
 *
 * <p>formatVersion 13 (GYM-215) adds {@code fonte}: the journal of the Fonte earned (source, amount, date).
 */
public record DataExportResponse(
        int formatVersion,
        UserProfileResponse profile,
        List<BodyMeasurementResponse> bodyMeasurements,
        List<BodyArea> physicalConstraints,
        List<WorkoutSummaryResponse> workouts,
        List<SessionSummaryResponse> sessions,
        List<SessionDetailResponse> sessionDetails,
        List<ExerciseDetailResponse> customExercises,
        List<ExportedMediaResponse> media,
        List<ConsentResponse> consents,
        SocialExportResponse social,
        SessionGoalsResponse goals,
        List<FonteEntryResponse> fonte,
        Instant exportedAt) {

    public static final int FORMAT_VERSION = 13;

    /** Copy with every user media URL mapped, used to sign them on the way out (KAN-107). */
    public DataExportResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new DataExportResponse(
                formatVersion,
                profile == null ? null : profile.withAvatarUrl(mapper),
                bodyMeasurements,
                physicalConstraints,
                workouts,
                sessions,
                sessionDetails.stream().map(session -> session.withPhotoUrl(mapper)).toList(),
                customExercises.stream().map(exercise -> exercise.withMediaUrls(mapper)).toList(),
                media.stream().map(item -> item.withUrl(mapper)).toList(),
                consents,
                social == null ? null : social.withMediaUrls(mapper),
                goals,
                fonte,
                exportedAt);
    }
}
