package com.gymio.muscle.dto;

import java.math.BigDecimal;

public record MuscleResponse(
        String code,
        String name,
        String parentCode,
        BigDecimal frontPositionX,
        BigDecimal frontPositionY,
        BigDecimal backPositionX,
        BigDecimal backPositionY) {}
