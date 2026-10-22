package com.gymio.performance;

/**
 * Which recorded value a per-exercise level is derived from (Besoin.txt section 9). Chosen from
 * the exercise's standard when one exists, otherwise from the data the user actually logged.
 */
public enum ExerciseLevelBasis {
    /** Best estimated 1RM on the external load divided by the user's body weight. */
    RELATIVE_STRENGTH,
    /** Most repetitions done in a single set. */
    MAX_REPETITIONS,
    /** Longest duration held on a single set, in seconds. */
    MAX_DURATION_SECONDS
}
