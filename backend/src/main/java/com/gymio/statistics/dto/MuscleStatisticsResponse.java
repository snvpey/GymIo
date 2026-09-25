package com.gymio.statistics.dto;

import java.math.BigDecimal;

public record MuscleStatisticsResponse(
        String muscleCode, String muscleName, long sessionsCount, long setsCount, BigDecimal weightedVolumeKg) {}
