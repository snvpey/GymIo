package com.gymio.exercise.dto;

import com.gymio.common.enums.MeasurementProfile;
import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import java.util.UUID;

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
        String mediaAttribution) {}
