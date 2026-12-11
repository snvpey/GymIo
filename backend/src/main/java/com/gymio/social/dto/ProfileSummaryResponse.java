package com.gymio.social.dto;

import java.util.function.UnaryOperator;

/** One account in the search results: user name and avatar only, what even a private profile shows. */
public record ProfileSummaryResponse(String username, String avatarUrl) {

    public ProfileSummaryResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new ProfileSummaryResponse(username, mapper.apply(avatarUrl));
    }
}
