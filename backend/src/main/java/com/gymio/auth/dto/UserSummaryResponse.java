package com.gymio.auth.dto;

import com.gymio.common.enums.UserRole;
import com.gymio.user.User;
import java.util.UUID;

/**
 * emailVerified / phoneVerified drive the "confirm your e-mail" banner and the phone check in the
 * profile. phoneNumber is the user's own number, returned so the SMS screen can prefill it.
 * socialLogin is true for accounts linked to Google or Apple: the app then asks for "SUPPRIMER"
 * instead of the password to delete the account.
 */
public record UserSummaryResponse(
        UUID id,
        String email,
        String displayName,
        UserRole role,
        boolean emailVerified,
        String phoneNumber,
        boolean phoneVerified,
        boolean socialLogin) {

    public static UserSummaryResponse from(User user) {
        return new UserSummaryResponse(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                user.getRole(),
                user.getEmailVerifiedAt() != null,
                user.getPhoneNumber(),
                user.getPhoneNumber() != null && user.getPhoneVerifiedAt() != null,
                user.hasSocialLogin());
    }
}
