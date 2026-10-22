package com.gymio.auth.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.common.enums.UserRole;
import com.gymio.user.User;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class JwtServiceTest {

    private static final String SECRET = "unit-test-secret-not-for-production-use-0000000000";

    private final JwtService jwtService = new JwtService(new JwtProperties(SECRET, 60));

    private static User user(UserRole role) {
        User user = new User();
        ReflectionTestUtils.setField(user, "id", UUID.randomUUID());
        user.setEmail("role@example.com");
        user.setRole(role);
        return user;
    }

    @Test
    void newUser_defaultsToUserRole() {
        assertThat(new User().getRole()).isEqualTo(UserRole.USER);
    }

    @Test
    void token_carriesUserRole() {
        User user = user(UserRole.USER);

        AuthenticatedUser parsed = jwtService.parse(jwtService.generateToken(user)).orElseThrow();

        assertThat(parsed.id()).isEqualTo(user.getId());
        assertThat(parsed.role()).isEqualTo(UserRole.USER);
        assertThat(parsed.isAdmin()).isFalse();
    }

    @Test
    void token_carriesAdminRole() {
        AuthenticatedUser parsed =
                jwtService.parse(jwtService.generateToken(user(UserRole.ADMIN))).orElseThrow();

        assertThat(parsed.role()).isEqualTo(UserRole.ADMIN);
        assertThat(parsed.isAdmin()).isTrue();
    }

    @Test
    void legacyTokenWithoutRoleClaim_isTreatedAsUser() {
        Instant now = Instant.now();
        String legacyToken = Jwts.builder()
                .subject(UUID.randomUUID().toString())
                .claim("email", "legacy@example.com")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(10, ChronoUnit.MINUTES)))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8)))
                .compact();

        AuthenticatedUser parsed = jwtService.parse(legacyToken).orElseThrow();

        assertThat(parsed.role()).isEqualTo(UserRole.USER);
    }

    @Test
    void unknownRoleValue_isDowngradedToUser() {
        assertThat(JwtService.parseRole("SUPERUSER")).isEqualTo(UserRole.USER);
        assertThat(JwtService.parseRole(null)).isEqualTo(UserRole.USER);
        assertThat(JwtService.parseRole("ADMIN")).isEqualTo(UserRole.ADMIN);
    }

    @Test
    void adminAuthorities_includeUserAuthority() {
        AuthenticatedUser admin = new AuthenticatedUser(UUID.randomUUID(), "a@example.com", UserRole.ADMIN);
        AuthenticatedUser regular = new AuthenticatedUser(UUID.randomUUID(), "u@example.com", UserRole.USER);

        assertThat(JwtAuthenticationFilter.authoritiesFor(admin))
                .extracting(Object::toString)
                .containsExactlyInAnyOrder("ROLE_USER", "ROLE_ADMIN");
        assertThat(JwtAuthenticationFilter.authoritiesFor(regular))
                .extracting(Object::toString)
                .containsExactly("ROLE_USER");
    }
}
