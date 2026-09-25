package com.gymio.performance;

import java.math.BigDecimal;

/** Estimates a 1RM from a single set. Extensible by design (Besoin.txt section 33). */
public interface OneRepMaxEstimator {

    /** Returns the estimated 1RM, or {@code null} if not meaningful for this combination (e.g. only 1 rep). */
    BigDecimal estimate(BigDecimal loadKg, int repetitions);
}
