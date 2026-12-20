package com.gymio.auth.apple;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Jwks;
import io.jsonwebtoken.security.RsaPublicJwk;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class JwksAppleIdTokenVerifierTest {

    private static final String BUNDLE_ID = "com.gymio.app";
    private static final String ISSUER = "https://appleid.apple.com";

    private static KeyPair appleKeys;
    private static KeyPair otherKeys;
    private static String jwksJson;

    @BeforeAll
    static void setUp() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        appleKeys = generator.generateKeyPair();
        otherKeys = generator.generateKeyPair();
        RsaPublicJwk jwk = Jwks.builder().key((RSAPublicKey) appleKeys.getPublic()).id("apple-kid").build();
        jwksJson = new ObjectMapper().writeValueAsString(Map.of("keys", List.of(jwk)));
    }

    private static String token(KeyPair keys, String issuer, String audience, Instant expiry, Object emailVerified) {
        return Jwts.builder()
                .header().keyId("apple-kid").and()
                .issuer(issuer)
                .audience().add(audience).and()
                .subject("001234.abcd.0042")
                .claim("email", "abc123@privaterelay.appleid.com")
                .claim("email_verified", emailVerified)
                .issuedAt(Date.from(Instant.now()))
                .expiration(Date.from(expiry))
                .signWith(keys.getPrivate())
                .compact();
    }

    @Test
    void acceptsAValidAppleToken_withEmailVerifiedAsString() {
        var verifier = new JwksAppleIdTokenVerifier(BUNDLE_ID, () -> jwksJson);

        var identity = verifier.verify(token(appleKeys, ISSUER, BUNDLE_ID, Instant.now().plusSeconds(600), "true"));

        assertThat(identity).isPresent();
        assertThat(identity.get().subject()).isEqualTo("001234.abcd.0042");
        assertThat(identity.get().email()).isEqualTo("abc123@privaterelay.appleid.com");
        assertThat(identity.get().emailVerified()).isTrue();
    }

    @Test
    void rejectsWrongAudienceIssuerSignatureOrExpiry() {
        var verifier = new JwksAppleIdTokenVerifier(BUNDLE_ID, () -> jwksJson);
        Instant later = Instant.now().plusSeconds(600);

        assertThat(verifier.verify(token(appleKeys, ISSUER, "com.other.app", later, true))).isEmpty();
        assertThat(verifier.verify(token(appleKeys, "https://evil.example.com", BUNDLE_ID, later, true))).isEmpty();
        assertThat(verifier.verify(token(otherKeys, ISSUER, BUNDLE_ID, later, true))).isEmpty();
        assertThat(verifier.verify(token(appleKeys, ISSUER, BUNDLE_ID, Instant.now().minusSeconds(600), true)))
                .isEmpty();
        assertThat(verifier.verify("not-a-jwt")).isEmpty();
        assertThat(new JwksAppleIdTokenVerifier("", () -> jwksJson)
                        .verify(token(appleKeys, ISSUER, BUNDLE_ID, later, true)))
                .isEmpty();
    }

    @Test
    void preloadKeys_fetchesOnce_andAFailedPreloadStillLetsTheFirstSignInFetch() {
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        var verifier = new JwksAppleIdTokenVerifier(BUNDLE_ID, () -> {
            calls.incrementAndGet();
            return jwksJson;
        });
        verifier.preloadKeys();
        verifier.preloadKeys();
        assertThat(verifier.verify(token(appleKeys, ISSUER, BUNDLE_ID, Instant.now().plusSeconds(600), true)))
                .isPresent();
        assertThat(calls.get()).isEqualTo(1);

        var attempts = new java.util.concurrent.atomic.AtomicInteger();
        var flaky = new JwksAppleIdTokenVerifier(BUNDLE_ID, () -> {
            if (attempts.incrementAndGet() == 1) {
                throw new IllegalStateException("Apple unreachable");
            }
            return jwksJson;
        });
        flaky.preloadKeys();
        assertThat(flaky.verify(token(appleKeys, ISSUER, BUNDLE_ID, Instant.now().plusSeconds(600), true)))
                .isPresent();
    }
}
