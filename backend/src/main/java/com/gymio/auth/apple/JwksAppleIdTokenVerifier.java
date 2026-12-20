package com.gymio.auth.apple;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwsHeader;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.LocatorAdapter;
import io.jsonwebtoken.security.Jwk;
import io.jsonwebtoken.security.JwkSet;
import io.jsonwebtoken.security.Jwks;
import java.security.Key;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Verifies Apple ID tokens locally against Apple's public keys (JWKS), same approach as the
 * Google verifier: keys are cached and re-fetched when a token uses an unknown key id, at most
 * once a minute.
 */
public class JwksAppleIdTokenVerifier implements AppleIdTokenVerifier {

    public static final String APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";
    public static final String APPLE_ISSUER = "https://appleid.apple.com";

    private static final Logger log = LoggerFactory.getLogger(JwksAppleIdTokenVerifier.class);
    private static final Duration MIN_REFRESH_INTERVAL = Duration.ofMinutes(1);

    private final String audience;
    private final Supplier<String> jwksFetcher;

    private volatile Map<String, Key> keys = Map.of();
    private volatile Instant lastFetch = Instant.EPOCH;

    /**
     * @param audience the iOS bundle id
     * @param jwksFetcher returns the JSON of Apple's key set (HTTP in prod, fixed JSON in tests)
     */
    public JwksAppleIdTokenVerifier(String audience, Supplier<String> jwksFetcher) {
        this.audience = audience == null ? "" : audience.trim();
        this.jwksFetcher = jwksFetcher;
    }

    @Override
    public Optional<AppleIdentity> verify(String idToken) {
        if (audience.isEmpty() || idToken == null || idToken.isBlank()) {
            return Optional.empty();
        }
        try {
            Claims claims = Jwts.parser()
                    .keyLocator(new LocatorAdapter<Key>() {
                        @Override
                        protected Key locate(JwsHeader header) {
                            return keyFor(header.getKeyId());
                        }
                    })
                    .requireIssuer(APPLE_ISSUER)
                    .requireAudience(audience)
                    .build()
                    .parseSignedClaims(idToken.trim())
                    .getPayload();
            if (claims.getSubject() == null || claims.getSubject().isBlank()) {
                return Optional.empty();
            }
            // Apple sends email_verified as a boolean or as the string "true" depending on the flow.
            Object emailVerified = claims.get("email_verified");
            return Optional.of(new AppleIdentity(
                    claims.getSubject(),
                    claims.get("email", String.class),
                    Boolean.TRUE.equals(emailVerified) || "true".equals(String.valueOf(emailVerified))));
        } catch (JwtException | IllegalArgumentException e) {
            log.debug("Rejected Apple ID token: {}", e.getMessage());
            return Optional.empty();
        }
    }

    /**
     * Called once the server has started, so the first sign-in after a wake-up does not wait for
     * Apple's key set. A failed fetch leaves the refresh window open, so that sign-in still retries.
     */
    @Override
    public void preloadKeys() {
        if (audience.isEmpty() || !keys.isEmpty()) {
            return;
        }
        refreshKeys();
        if (keys.isEmpty()) {
            lastFetch = Instant.EPOCH;
        }
    }

    private Key keyFor(String keyId) {
        Key key = keyId == null ? null : keys.get(keyId);
        if (key == null && Instant.now().isAfter(lastFetch.plus(MIN_REFRESH_INTERVAL))) {
            refreshKeys();
            key = keyId == null ? null : keys.get(keyId);
        }
        if (key == null) {
            throw new JwtException("Unknown Apple signing key: " + keyId);
        }
        return key;
    }

    private synchronized void refreshKeys() {
        lastFetch = Instant.now();
        try {
            JwkSet set = Jwks.setParser().build().parse(jwksFetcher.get());
            Map<String, Key> fresh = new HashMap<>();
            for (Jwk<?> jwk : set.getKeys()) {
                if (jwk.getId() != null) {
                    fresh.put(jwk.getId(), jwk.toKey());
                }
            }
            keys = Map.copyOf(fresh);
        } catch (RuntimeException e) {
            // Keep the previous keys: an Apple hiccup must not break sign-in with a cached key.
            log.warn("Could not refresh Apple signing keys: {}", e.getMessage());
        }
    }
}
