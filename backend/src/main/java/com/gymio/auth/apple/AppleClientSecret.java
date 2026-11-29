package com.gymio.auth.apple;

import io.jsonwebtoken.Jwts;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;

/**
 * Builds the "client_secret" Apple expects on its token endpoints: a short-lived JWT signed
 * (ES256) with the Sign in with Apple .p8 key. See Apple's "Creating a client secret".
 */
final class AppleClientSecret {

    private static final Duration LIFETIME = Duration.ofMinutes(5);

    private AppleClientSecret() {}

    static String create(AppleAuthProperties properties, Instant now) {
        return Jwts.builder()
                .header()
                .keyId(properties.keyId())
                .and()
                .issuer(properties.teamId())
                .subject(properties.bundleId())
                .audience()
                .add(JwksAppleIdTokenVerifier.APPLE_ISSUER)
                .and()
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(LIFETIME)))
                .signWith(parsePrivateKey(properties.privateKey()), Jwts.SIG.ES256)
                .compact();
    }

    /** Reads the .p8 content (PKCS#8 PEM). Accepts literal "\n" as typed in a dashboard env var. */
    static PrivateKey parsePrivateKey(String pem) {
        String base64 = pem.replace("\\n", "\n")
                .replace("-----BEGIN PRIVATE KEY-----", "")
                .replace("-----END PRIVATE KEY-----", "")
                .replaceAll("\\s", "");
        try {
            byte[] der = Base64.getDecoder().decode(base64);
            return KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(der));
        } catch (Exception e) {
            throw new IllegalStateException("Invalid Apple private key (gymio.auth.apple.private-key)", e);
        }
    }
}
