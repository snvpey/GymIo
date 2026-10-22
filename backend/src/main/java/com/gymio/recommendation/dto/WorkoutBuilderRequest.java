package com.gymio.recommendation.dto;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.VarietyPreference;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.List;

/**
 * {@code variationSeed} (KAN-75, "régénérer") : 0 ou absent = proposition de base ; chaque valeur
 * suivante décale le choix dans la liste classée pour proposer d'autres exercices, toujours parmi
 * les candidats validés par le Rules Engine.
 */
public record WorkoutBuilderRequest(
        @NotEmpty List<String> targetMuscleCodes,
        @Min(1) @Max(7) int sessionsPerWeek,
        @Positive int averageSessionDurationMinutes,
        ExperienceLevel level,
        @NotNull VarietyPreference varietyPreference,
        List<String> objectives,
        List<String> constraints,
        @Min(0) Integer variationSeed) {

    /** Constructeur historique, sans graine de variation. */
    public WorkoutBuilderRequest(
            List<String> targetMuscleCodes,
            int sessionsPerWeek,
            int averageSessionDurationMinutes,
            ExperienceLevel level,
            VarietyPreference varietyPreference,
            List<String> objectives,
            List<String> constraints) {
        this(targetMuscleCodes, sessionsPerWeek, averageSessionDurationMinutes, level, varietyPreference, objectives,
                constraints, null);
    }

    public int variationSeedOrZero() {
        return variationSeed == null ? 0 : variationSeed;
    }
}
