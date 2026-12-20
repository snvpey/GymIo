package com.gymio.social;

/** What happened to an accepted follow (GYM-214). A request that is never accepted leaves no event. */
public enum FollowEventType {
    FOLLOWED,
    UNFOLLOWED
}
