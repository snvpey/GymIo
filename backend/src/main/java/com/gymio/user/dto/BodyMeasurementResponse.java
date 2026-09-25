package com.gymio.user.dto;

import com.gymio.user.BodyMeasurement;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record BodyMeasurementResponse(
        UUID id,
        Instant measuredAt,
        BigDecimal weightKg,
        BigDecimal heightCm,
        BigDecimal armCircumferenceCm,
        BigDecimal waistCircumferenceCm) {

    public static BodyMeasurementResponse from(BodyMeasurement measurement) {
        return new BodyMeasurementResponse(
                measurement.getId(),
                measurement.getMeasuredAt(),
                measurement.getWeightKg(),
                measurement.getHeightCm(),
                measurement.getArmCircumferenceCm(),
                measurement.getWaistCircumferenceCm());
    }
}
