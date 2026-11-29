package com.gymio.auth.apple;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Sign in with Apple.
 *
 * <ul>
 *   <li>bundleId: iOS bundle id (com.gymio.app), the "aud" of ID tokens issued to the app. Empty
 *       means Apple sign-in is off.
 *   <li>teamId, keyId, privateKey: the Sign in with Apple key (.p8) from the Apple Developer
 *       account. Only needed to exchange the authorization code and revoke tokens on account
 *       deletion. privateKey is the content of the .p8 file (PEM, "\n" escapes accepted).
 * </ul>
 */
@ConfigurationProperties(prefix = "gymio.auth.apple")
public record AppleAuthProperties(String bundleId, String teamId, String keyId, String privateKey) {

    public AppleAuthProperties {
        bundleId = clean(bundleId);
        teamId = clean(teamId);
        keyId = clean(keyId);
        privateKey = privateKey == null ? "" : privateKey.trim();
    }

    public boolean enabled() {
        return !bundleId.isEmpty();
    }

    /** True when the server can talk to Apple's token endpoints (code exchange and revocation). */
    public boolean revocationConfigured() {
        return enabled() && !teamId.isEmpty() && !keyId.isEmpty() && !privateKey.isEmpty();
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
