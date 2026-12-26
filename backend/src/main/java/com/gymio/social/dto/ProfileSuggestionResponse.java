package com.gymio.social.dto;

import java.util.function.UnaryOperator;

/**
 * GYM-224: an account suggested to follow (« Personnes à suivre » on Home). Always a public
 * profile, so the user name, avatar and bio are what anyone signed in already sees on it.
 * GYM-233: {@code demo}, a GymIo demo account (« Compte GymIo » badge).
 */
public record ProfileSuggestionResponse(String username, String avatarUrl, String bio, boolean demo) {

    public ProfileSuggestionResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new ProfileSuggestionResponse(username, mapper.apply(avatarUrl), bio, demo);
    }
}
