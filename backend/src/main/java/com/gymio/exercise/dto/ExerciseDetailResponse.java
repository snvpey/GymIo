package com.gymio.exercise.dto;

import com.gymio.common.enums.MeasurementProfile;
import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;

public record ExerciseDetailResponse(
        UUID id,
        String code,
        String name,
        String description,
        boolean systemExercise,
        String movementType,
        BigDecimal estimatedCaloriesPerMinute,
        String instructions,
        Set<MeasurementProfile> measurementProfiles,
        List<MuscleTargetResponse> muscles,
        String photoUrl,
        String videoUrl,
        String mediaAttribution) {

    /** Copy with {@code photoUrl}/{@code videoUrl} mapped, used to sign user media (KAN-107). */
    public ExerciseDetailResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new ExerciseDetailResponse(
                id, code, name, description, systemExercise, movementType, estimatedCaloriesPerMinute,
                instructions, measurementProfiles, muscles, mapper.apply(photoUrl), mapper.apply(videoUrl),
                mediaAttribution);
    }
}
