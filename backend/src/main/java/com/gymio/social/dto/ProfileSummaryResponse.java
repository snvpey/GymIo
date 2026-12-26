package com.gymio.social.dto;

import java.util.function.UnaryOperator;

/**
 * One account in the search results: user name and avatar only, what even a private profile shows.
 * GYM-233: {@code demo}, a GymIo demo account (« Compte GymIo » badge).
 */
public record ProfileSummaryResponse(String username, String avatarUrl, boolean demo) {

    public ProfileSummaryResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new ProfileSummaryResponse(username, mapper.apply(avatarUrl), demo);
    }
}
