package com.gymio.auth.dto;

import com.gymio.common.enums.UserRole;
import com.gymio.user.User;
import java.util.UUID;

/**
 * emailVerified is true for accounts linked to Apple or Google, which verify the address
 * themselves (GYM-163: the app no longer asks to confirm it). phoneVerified drives the phone check
 * in the profile. phoneNumber is the user's own number, returned so the SMS screen can prefill it.
 * socialLogin is true for accounts linked to Google or Apple: the app then asks for "SUPPRIMER"
 * instead of the password to delete the account. profileComplete is false for an account just
 * created by Apple or Google until the onboarding is finished (GYM-161): the app shows nothing else.
 */
public record UserSummaryResponse(
        UUID id,
        String email,
        String displayName,
        UserRole role,
        boolean emailVerified,
        String phoneNumber,
        boolean phoneVerified,
        boolean socialLogin,
        boolean profileComplete) {

    public static UserSummaryResponse from(User user) {
        return new UserSummaryResponse(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                user.getRole(),
                user.getEmailVerifiedAt() != null,
                user.getPhoneNumber(),
                user.getPhoneNumber() != null && user.getPhoneVerifiedAt() != null,
                user.hasSocialLogin(),
                user.isProfileComplete());
    }
}
