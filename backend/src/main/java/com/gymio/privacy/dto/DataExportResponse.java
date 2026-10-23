package com.gymio.privacy.dto;

import com.gymio.constraint.BodyArea;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.SessionSummaryResponse;
import com.gymio.user.dto.BodyMeasurementResponse;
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
        Instant exportedAt) {

    public static final int FORMAT_VERSION = 2;

    /** Copy with every user media URL mapped, used to sign them on the way out (KAN-107). */
    public DataExportResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new DataExportResponse(
                formatVersion,
                profile == null ? null : profile.withAvatarUrl(mapper),
                bodyMeasurements,
                physicalConstraints,
                workouts,
                sessions,
                sessionDetails,
                customExercises.stream().map(exercise -> exercise.withMediaUrls(mapper)).toList(),
                media.stream().map(item -> item.withUrl(mapper)).toList(),
                consents,
                exportedAt);
    }
}
