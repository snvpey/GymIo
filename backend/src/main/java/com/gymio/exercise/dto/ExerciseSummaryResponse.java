package com.gymio.exercise.dto;

import com.gymio.common.enums.MeasurementProfile;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;

public record ExerciseSummaryResponse(
        UUID id,
        String code,
        String name,
        boolean systemExercise,
        String movementType,
        Set<MeasurementProfile> measurementProfiles,
        List<MuscleTargetResponse> muscles,
        String photoUrl,
        String videoUrl,
        String mediaAttribution) {

    /** Copy with {@code photoUrl}/{@code videoUrl} mapped, used to sign user media (KAN-107). */
    public ExerciseSummaryResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new ExerciseSummaryResponse(
                id, code, name, systemExercise, movementType, measurementProfiles, muscles,
                mapper.apply(photoUrl), mapper.apply(videoUrl), mediaAttribution);
    }
}
