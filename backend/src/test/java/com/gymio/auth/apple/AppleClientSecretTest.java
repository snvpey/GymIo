package com.gymio.auth.apple;

import static org.assertj.core.api.Assertions.assertThat;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.spec.ECGenParameterSpec;
import java.time.Instant;
import java.util.Base64;
import org.junit.jupiter.api.Test;

class AppleClientSecretTest {

    @Test
    void signsAnEs256JwtWithTheP8Key_andAcceptsEscapedNewlines() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair keys = generator.generateKeyPair();
        String body = Base64.getMimeEncoder(64, "\n".getBytes()).encodeToString(keys.getPrivate().getEncoded());
        // As pasted in a dashboard env var: real newlines replaced by the two characters "\n".
        String pem = ("-----BEGIN PRIVATE KEY-----\n" + body + "\n-----END PRIVATE KEY-----").replace("\n", "\\n");

        String secret = AppleClientSecret.create(
                new AppleAuthProperties("com.gymio.app", "TEAM123", "KEY123", pem), Instant.now());

        Claims claims = Jwts.parser().verifyWith(keys.getPublic()).build().parseSignedClaims(secret).getPayload();
        assertThat(claims.getIssuer()).isEqualTo("TEAM123");
        assertThat(claims.getSubject()).isEqualTo("com.gymio.app");
        assertThat(claims.getAudience()).containsExactly("https://appleid.apple.com");
    }
}
