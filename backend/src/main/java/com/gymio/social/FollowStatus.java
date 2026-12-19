package com.gymio.social;

/** A follow is PENDING while a private account has not accepted the request (GYM-166). */
public enum FollowStatus {
    PENDING,
    ACCEPTED
}
