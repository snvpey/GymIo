package com.gymio.user.dto;

import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.time.Instant;

public record BodyMeasurementRequest(
        @Positive BigDecimal weightKg,
        @Positive BigDecimal heightCm,
        @Positive BigDecimal armCircumferenceCm,
        @Positive BigDecimal waistCircumferenceCm,
        Instant measuredAt) {}
