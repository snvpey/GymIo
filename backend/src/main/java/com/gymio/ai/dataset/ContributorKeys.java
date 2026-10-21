package com.gymio.ai.dataset;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.HexFormat;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Derives the pseudonymous {@code contributor_key} from a user id: HMAC-SHA256 keyed by a server
 * secret, so the dataset alone cannot be joined back to {@code users} without that secret.
 */
final class ContributorKeys {

    private static final String ALGORITHM = "HmacSHA256";

    private ContributorKeys() {}

    static String of(UUID userId, String secret) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("AI dataset pseudonymization secret is not configured");
        }
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), ALGORITHM));
            byte[] digest = mac.doFinal(userId.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Unable to compute contributor key", e);
        }
    }
}
