package com.gymio.recommendation.dto;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.VarietyPreference;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.List;

public record WorkoutBuilderRequest(
        @NotEmpty List<String> targetMuscleCodes,
        @Min(1) @Max(7) int sessionsPerWeek,
        @Positive int averageSessionDurationMinutes,
        ExperienceLevel level,
        @NotNull VarietyPreference varietyPreference,
        List<String> objectives,
        List<String> constraints) {}
