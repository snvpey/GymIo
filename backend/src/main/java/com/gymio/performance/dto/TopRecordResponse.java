package com.gymio.performance.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * One entry in the cross-exercise personal-records leaderboard ("The Vault").
 * Ranked by estimated 1RM, which is the only metric comparable across different
 * exercises (Besoin.txt section 33 — 1RM is only computed where it is meaningful,
 * so exercises with no weighted-reps sets never produce an entry here).
 */
public record TopRecordResponse(
        UUID exerciseId,
        String exerciseCode,
        String exerciseName,
        BigDecimal estimatedOneRepMaxKg,
        Instant achievedAt) {}
