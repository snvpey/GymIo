package com.gymio.beta.dto;

import java.math.BigDecimal;

/**
 * {@code estimatedOneRepMaxKg} is the minimum across every qualifying source exercise — a
 * deliberately conservative "estimation minimale réaliste" (Besoin.txt section 46), never an
 * optimistic average, and never claimed as an exact prediction.
 */
public record InterExerciseEstimationResponse(BigDecimal estimatedOneRepMaxKg, int sourceExerciseCount, boolean sufficientData) {}
