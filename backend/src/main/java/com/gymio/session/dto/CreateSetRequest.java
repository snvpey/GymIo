package com.gymio.session.dto;

import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record CreateSetRequest(
        @PositiveOrZero Integer repetitions,
        @PositiveOrZero Integer durationSeconds,
        @PositiveOrZero BigDecimal externalLoadKg,
        @Size(max = 2000) String notes) {}
