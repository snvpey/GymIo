package com.gymio.performance;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

/** Time windows offered for the progression graph (Besoin.txt section 31). */
public enum ProgressionPeriod {
    SEVEN_DAYS,
    THIRTY_DAYS,
    THREE_MONTHS,
    SIX_MONTHS,
    ONE_YEAR,
    ALL;

    public Instant cutoff(Instant now) {
        return switch (this) {
            case SEVEN_DAYS -> now.minus(7, ChronoUnit.DAYS);
            case THIRTY_DAYS -> now.minus(30, ChronoUnit.DAYS);
            case THREE_MONTHS -> now.minus(90, ChronoUnit.DAYS);
            case SIX_MONTHS -> now.minus(180, ChronoUnit.DAYS);
            case ONE_YEAR -> now.minus(365, ChronoUnit.DAYS);
            case ALL -> Instant.EPOCH;
        };
    }
}
