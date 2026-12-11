package com.gymio.social.dto;

import java.math.BigDecimal;
import java.time.Instant;

/** A record on a public profile: estimated 1RM from the external load only (never the body weight). */
public record PublicRecordResponse(
        String exerciseCode, String exerciseName, BigDecimal estimatedOneRepMaxKg, Instant achievedAt) {}
