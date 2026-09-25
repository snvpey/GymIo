package com.gymio.exercise.dto;

import com.gymio.common.enums.MeasurementProfile;
import java.util.List;
import java.util.Set;
import java.util.UUID;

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
        String mediaAttribution) {}
