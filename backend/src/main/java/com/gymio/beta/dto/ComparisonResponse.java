package com.gymio.beta.dto;

import java.math.BigDecimal;

/**
 * {@code sufficientData=false} means {@code averageValueKg} must be ignored (may be null or stale)
 * — never render a comparison without checking this flag first. Never claims absolute truth
 * (Besoin.txt section 45) — the frontend must always pair this with a fixed disclaimer.
 */
public record ComparisonResponse(
        BigDecimal yourValueKg, BigDecimal averageValueKg, int sampleSize, boolean segmentedBySex, boolean sufficientData) {}
