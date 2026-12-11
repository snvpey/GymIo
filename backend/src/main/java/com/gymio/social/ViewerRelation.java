package com.gymio.social;

/** Where the signed-in user stands with the profile they look at (GYM-166). */
public enum ViewerRelation {
    /** Their own profile. */
    SELF,
    /** No follow, no request. */
    NONE,
    /** Request sent to a private account, not accepted yet. */
    REQUESTED,
    /** Accepted follow. */
    FOLLOWING
}
