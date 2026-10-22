package com.gymio.auth.security;

import com.gymio.common.enums.UserRole;
import java.util.UUID;

/** Principal stored in the Spring Security context for a JWT-authenticated request. */
public record AuthenticatedUser(UUID id, String email, UserRole role) {

    public AuthenticatedUser {
        if (role == null) {
            role = UserRole.USER;
        }
    }

    public boolean isAdmin() {
        return role == UserRole.ADMIN;
    }
}
