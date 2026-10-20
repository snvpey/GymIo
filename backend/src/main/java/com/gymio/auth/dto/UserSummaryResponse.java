package com.gymio.auth.dto;

import com.gymio.common.enums.UserRole;
import com.gymio.user.User;
import java.util.UUID;

public record UserSummaryResponse(UUID id, String email, String displayName, UserRole role) {

    public static UserSummaryResponse from(User user) {
        return new UserSummaryResponse(user.getId(), user.getEmail(), user.getDisplayName(), user.getRole());
    }
}
