package com.gymio.auth.google;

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
import java.util.Set;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Verifies Google ID tokens locally against Google's public keys (JWKS), as Google recommends,
 * instead of calling the tokeninfo endpoint for each sign-in. Keys are cached and re-fetched when
 * a token uses an unknown key id (Google rotates them), at most once a minute.
 */
public class JwksGoogleIdTokenVerifier implements GoogleIdTokenVerifier {

    public static final String GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";

    private static final Logger log = LoggerFactory.getLogger(JwksGoogleIdTokenVerifier.class);
    private static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");
    private static final Duration MIN_REFRESH_INTERVAL = Duration.ofMinutes(1);

    private final String clientId;
    private final Supplier<String> jwksFetcher;

    private volatile Map<String, Key> keys = Map.of();
    private volatile Instant lastFetch = Instant.EPOCH;

    /** @param jwksFetcher returns the JSON of Google's key set (HTTP in prod, fixed JSON in tests) */
    public JwksGoogleIdTokenVerifier(String clientId, Supplier<String> jwksFetcher) {
        this.clientId = clientId == null ? "" : clientId.trim();
        this.jwksFetcher = jwksFetcher;
    }

    @Override
    public Optional<GoogleIdentity> verify(String idToken) {
        if (clientId.isEmpty() || idToken == null || idToken.isBlank()) {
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
                    .requireAudience(clientId)
                    .build()
                    .parseSignedClaims(idToken.trim())
                    .getPayload();
            if (!ISSUERS.contains(claims.getIssuer()) || claims.getSubject() == null) {
                return Optional.empty();
            }
            Object emailVerified = claims.get("email_verified");
            return Optional.of(new GoogleIdentity(
                    claims.getSubject(),
                    claims.get("email", String.class),
                    Boolean.TRUE.equals(emailVerified) || "true".equals(String.valueOf(emailVerified)),
                    claims.get("given_name", String.class),
                    claims.get("family_name", String.class)));
        } catch (JwtException | IllegalArgumentException e) {
            log.debug("Rejected Google ID token: {}", e.getMessage());
            return Optional.empty();
        }
    }

    /**
     * Called once the server has started, so the first sign-in after a wake-up does not wait for
     * Google's key set. A failed fetch leaves the refresh window open, so that sign-in still retries.
     */
    @Override
    public void preloadKeys() {
        if (clientId.isEmpty() || !keys.isEmpty()) {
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
            throw new JwtException("Unknown Google signing key: " + keyId);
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
            // Keep the previous keys: a Google hiccup must not break sign-in with a cached key.
            log.warn("Could not refresh Google signing keys: {}", e.getMessage());
        }
    }
}
