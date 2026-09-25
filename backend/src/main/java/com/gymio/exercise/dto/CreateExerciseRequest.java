package com.gymio.exercise.dto;

import com.gymio.common.enums.MeasurementProfile;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Set;

public record CreateExerciseRequest(
        @NotBlank @Size(max = 150) String name,
        @Size(max = 2000) String description,
        @Size(max = 50) String movementType,
        @Size(max = 2000) String instructions,
        @NotEmpty Set<MeasurementProfile> measurementProfiles,
        @NotEmpty List<MuscleTargetRequest> muscles,
        @Size(max = 2000) String photoUrl,
        @Size(max = 2000) String videoUrl) {}
