package com.gymio.performance.dto;

import java.math.BigDecimal;

public record PersonalRecordsResponse(
        BigDecimal maxExternalLoadKg,
        Integer maxRepetitions,
        Integer maxDurationSeconds,
        BigDecimal maxVolumeExternalLoadKg,
        BigDecimal maxVolumeTotalEstimatedKg,
        BigDecimal maxEstimatedOneRepMaxKg) {}
