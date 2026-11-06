package com.gymio.auth.google;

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
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class JwksGoogleIdTokenVerifierTest {

    private static final String CLIENT_ID = "123-web.apps.googleusercontent.com";

    private static KeyPair googleKeys;
    private static KeyPair otherKeys;
    private static String jwksJson;

    @BeforeAll
    static void setUp() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        googleKeys = generator.generateKeyPair();
        otherKeys = generator.generateKeyPair();
        RsaPublicJwk jwk = Jwks.builder().key((RSAPublicKey) googleKeys.getPublic()).id("kid-1").build();
        jwksJson = new ObjectMapper().writeValueAsString(Map.of("keys", List.of(jwk)));
    }

    private static String token(KeyPair keys, String issuer, String audience, Instant expiry, Object emailVerified) {
        return Jwts.builder()
                .header().keyId("kid-1").and()
                .issuer(issuer)
                .audience().add(audience).and()
                .subject("google-sub-42")
                .claim("email", "Alexis@Example.com")
                .claim("email_verified", emailVerified)
                .claim("given_name", "Alexis")
                .claim("family_name", "Hummel")
                .issuedAt(Date.from(Instant.now()))
                .expiration(Date.from(expiry))
                .signWith(keys.getPrivate())
                .compact();
    }

    @Test
    void acceptsAValidGoogleToken() {
        var verifier = new JwksGoogleIdTokenVerifier(CLIENT_ID, () -> jwksJson);

        var identity = verifier.verify(
                token(googleKeys, "https://accounts.google.com", CLIENT_ID, Instant.now().plusSeconds(600), true));

        assertThat(identity).isPresent();
        assertThat(identity.get().subject()).isEqualTo("google-sub-42");
        assertThat(identity.get().email()).isEqualTo("Alexis@Example.com");
        assertThat(identity.get().emailVerified()).isTrue();
        assertThat(identity.get().givenName()).isEqualTo("Alexis");
    }

    @Test
    void readsEmailVerifiedSentAsString() {
        var verifier = new JwksGoogleIdTokenVerifier(CLIENT_ID, () -> jwksJson);

        var identity = verifier.verify(
                token(googleKeys, "accounts.google.com", CLIENT_ID, Instant.now().plusSeconds(600), "true"));

        assertThat(identity).hasValueSatisfying(i -> assertThat(i.emailVerified()).isTrue());
    }

    @Test
    void rejectsWrongAudienceIssuerSignatureOrExpiry() {
        var verifier = new JwksGoogleIdTokenVerifier(CLIENT_ID, () -> jwksJson);
        Instant later = Instant.now().plusSeconds(600);

        assertThat(verifier.verify(token(googleKeys, "https://accounts.google.com", "other-client", later, true))).isEmpty();
        assertThat(verifier.verify(token(googleKeys, "https://evil.example.com", CLIENT_ID, later, true))).isEmpty();
        assertThat(verifier.verify(token(otherKeys, "https://accounts.google.com", CLIENT_ID, later, true))).isEmpty();
        assertThat(verifier.verify(
                        token(googleKeys, "https://accounts.google.com", CLIENT_ID, Instant.now().minusSeconds(600), true)))
                .isEmpty();
        assertThat(verifier.verify("not-a-jwt")).isEmpty();
    }

    @Test
    void disabledWithoutClientId_andKeysFetchedOnce() {
        AtomicInteger fetches = new AtomicInteger();
        var verifier = new JwksGoogleIdTokenVerifier(CLIENT_ID, () -> {
            fetches.incrementAndGet();
            return jwksJson;
        });
        String valid = token(googleKeys, "https://accounts.google.com", CLIENT_ID, Instant.now().plusSeconds(600), true);

        assertThat(verifier.verify(valid)).isPresent();
        assertThat(verifier.verify(valid)).isPresent();
        assertThat(fetches.get()).isEqualTo(1);

        assertThat(new JwksGoogleIdTokenVerifier("", () -> jwksJson).verify(valid)).isEmpty();
    }
}
