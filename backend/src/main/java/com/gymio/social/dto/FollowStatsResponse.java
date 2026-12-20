package com.gymio.social.dto;

/**
 * Followers and follows of the signed-in user, with how they changed over the last
 * {@code changeWindowDays} days (GYM-214): accounts gained minus accounts lost, 0 when nothing
 * changed (the app then shows no change at all).
 */
public record FollowStatsResponse(
        long followers, long following, long followersChange, long followingChange, int changeWindowDays) {}
