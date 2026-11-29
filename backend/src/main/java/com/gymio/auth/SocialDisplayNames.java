package com.gymio.auth;

import com.gymio.user.UserRepository;
import java.security.SecureRandom;
import java.util.UUID;

/** Default pseudo for accounts created with Google or Apple (the user can change it later). */
public final class SocialDisplayNames {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int DISPLAY_NAME_MAX = 20;

    private SocialDisplayNames() {}

    /** "Alexis" or the e-mail local part, cleaned; a 4-digit suffix when the name is taken. */
    public static String unique(String givenName, String email, UserRepository userRepository) {
        String source = givenName != null && !givenName.isBlank() ? givenName : localPart(email);
        String base = source.replaceAll("[^A-Za-z0-9_]", "");
        if (base.length() < 3) {
            base = "athlete";
        }
        base = truncate(base, DISPLAY_NAME_MAX - 5);
        if (!userRepository.existsByDisplayNameIgnoreCase(base)) {
            return base;
        }
        for (int attempt = 0; attempt < 20; attempt++) {
            String candidate = base + "_" + (1000 + RANDOM.nextInt(9000));
            if (!userRepository.existsByDisplayNameIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return base + "_" + UUID.randomUUID().toString().substring(0, 8);
    }

    public static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max);
    }

    private static String localPart(String email) {
        if (email == null) {
            return "";
        }
        int at = email.indexOf('@');
        return at < 0 ? email : email.substring(0, at);
    }
}
