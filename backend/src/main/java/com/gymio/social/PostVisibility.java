package com.gymio.social;

/** Who may read a post (GYM-202). */
public enum PostVisibility {
    /** Accepted followers of the author (default). */
    FOLLOWERS,
    /** Every signed-in user, but only while the author's profile is public. */
    PUBLIC
}
