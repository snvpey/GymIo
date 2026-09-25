package com.gymio.performance.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record LastPerformanceResponse(Instant sessionStartedAt, List<SetSnapshot> sets) {

    public record SetSnapshot(
            Integer repetitions,
            Integer durationSeconds,
            BigDecimal externalLoadKg,
            BigDecimal bodyWeightAtSetKg,
            BigDecimal estimatedTotalLoadKg) {}
}
