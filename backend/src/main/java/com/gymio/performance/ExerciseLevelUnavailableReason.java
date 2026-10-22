package com.gymio.performance;

/**
 * Why no level could be computed for an exercise. Sent as a code, translated by the client (i18n
 * by codes, never a hard-coded sentence).
 */
public enum ExerciseLevelUnavailableReason {
    /** No usable set recorded for this exercise (cancelled / excluded sessions do not count). */
    NO_DATA,
    /** The level is a load-to-body-weight ratio and no body weight measurement exists yet. */
    BODY_WEIGHT_REQUIRED
}
