package com.gymio.auth;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.common.enums.UserRole;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * KAN-32: /api/admin/** is reserved to ADMIN. No production admin endpoint exists yet, so a
 * test-only controller is mounted under that prefix to exercise the security rule end to end.
 */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(RoleAuthorizationTest.AdminProbeController.class)
class RoleAuthorizationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    /** Registered only through {@code @Import} (excluded from component scanning by {@code @TestComponent}). */
    @TestComponent
    @RestController
    static class AdminProbeController {
        @GetMapping("/api/admin/probe")
        Map<String, String> probe() {
            return Map.of("status", "ok");
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private UserRepository userRepository;

    @Test
    void registration_alwaysCreatesUserRole() {
        AuthResponse response = register("role-new@example.com", "role_new");

        assertThat(response.user().role()).isEqualTo(UserRole.USER);
        assertThat(userRepository.findRoleById(response.user().id())).contains(UserRole.USER);
    }

    @Test
    void adminPath_rejectsAnonymous() {
        ResponseEntity<ProblemDetail> response =
                restTemplate.exchange(url("/api/admin/probe"), HttpMethod.GET, HttpEntity.EMPTY, ProblemDetail.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void adminPath_forbiddenForRegularUser() {
        AuthResponse user = register("role-user@example.com", "role_user");

        ResponseEntity<ProblemDetail> response = restTemplate.exchange(
                url("/api/admin/probe"), HttpMethod.GET, authorized(user.accessToken()), ProblemDetail.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(response.getBody().getProperties()).containsEntry("errorCode", "auth.forbidden");
    }

    @Test
    void adminPath_allowedForAdmin_andAdminKeepsUserAccess() {
        AuthResponse registered = register("role-admin@example.com", "role_admin");
        setRole(registered, UserRole.ADMIN);
        String adminToken = login("role-admin@example.com");

        ResponseEntity<String> admin =
                restTemplate.exchange(url("/api/admin/probe"), HttpMethod.GET, authorized(adminToken), String.class);
        ResponseEntity<String> me =
                restTemplate.exchange(url("/api/auth/me"), HttpMethod.GET, authorized(adminToken), String.class);

        assertThat(admin.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(me.getBody()).contains("\"role\":\"ADMIN\"");
    }

    @Test
    void demotedAdmin_losesAccessImmediately_evenWithOldToken() {
        AuthResponse registered = register("role-demoted@example.com", "role_demoted");
        setRole(registered, UserRole.ADMIN);
        String adminToken = login("role-demoted@example.com");

        setRole(registered, UserRole.USER);

        ResponseEntity<ProblemDetail> response = restTemplate.exchange(
                url("/api/admin/probe"), HttpMethod.GET, authorized(adminToken), ProblemDetail.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void userToken_doesNotGainAdminBeforeNewLogin() {
        AuthResponse registered = register("role-promoted@example.com", "role_promoted");
        setRole(registered, UserRole.ADMIN);

        ResponseEntity<ProblemDetail> withOldToken = restTemplate.exchange(
                url("/api/admin/probe"), HttpMethod.GET, authorized(registered.accessToken()), ProblemDetail.class);
        assertThat(withOldToken.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    private void setRole(AuthResponse registered, UserRole role) {
        User user = userRepository.findById(registered.user().id()).orElseThrow();
        user.setRole(role);
        userRepository.save(user);
    }

    private AuthResponse register(String email, String displayName) {
        RegisterRequest request =
                new RegisterRequest(email, "password123", "Rita", "Role", displayName, null, null, null, null, null, null, null);
        ResponseEntity<AuthResponse> response =
                restTemplate.postForEntity(url("/api/auth/register"), request, AuthResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    private String login(String email) {
        ResponseEntity<AuthResponse> response = restTemplate.postForEntity(
                url("/api/auth/login"), new LoginRequest(email, "password123"), AuthResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody().accessToken();
    }

    private HttpEntity<Void> authorized(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return new HttpEntity<>(headers);
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }
}
