package com.gymio.performance.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record ProgressionPointResponse(Instant sessionStartedAt, BigDecimal value) {}
