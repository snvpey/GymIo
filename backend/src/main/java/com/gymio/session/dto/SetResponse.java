package com.gymio.session.dto;

import com.gymio.session.CalorieEstimator;
import com.gymio.session.Set;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record SetResponse(
        UUID id,
        int orderIndex,
        Instant performedAt,
        Integer repetitions,
        Integer durationSeconds,
        BigDecimal externalLoadKg,
        BigDecimal bodyWeightAtSetKg,
        BigDecimal estimatedTotalLoadKg,
        String notes,
        /** Estimation (KAN-62), {@code null} si non estimable. Jamais une mesure. */
        BigDecimal estimatedCalories) {

    public static SetResponse from(Set set) {
        return new SetResponse(
                set.getId(),
                set.getOrderIndex(),
                set.getPerformedAt(),
                set.getRepetitions(),
                set.getDurationSeconds(),
                set.getExternalLoadKg(),
                set.getBodyWeightAtSetKg(),
                set.getEstimatedTotalLoadKg(),
                set.getNotes(),
                CalorieEstimator.estimate(set));
    }
}
