package com.gymio.exercise.dto;

import com.gymio.common.enums.MuscleRole;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record MuscleTargetRequest(@NotBlank String muscleCode, @NotNull MuscleRole role) {}
