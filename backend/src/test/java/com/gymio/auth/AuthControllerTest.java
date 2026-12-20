package com.gymio.auth;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.common.enums.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AuthControllerTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    private static RegisterRequest registerRequest(String email, String displayName) {
        return new RegisterRequest(email, "password123", "Bob", "Builder", displayName, null, null, null, null, null, null, null);
    }

    @Test
    void warmup_isPublic_andAnswersWithoutBody() {
        // GYM-197: the app pings it at launch, before any sign-in.
        ResponseEntity<Void> response = restTemplate.getForEntity(url("/api/auth/warmup"), Void.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    }

    @Test
    void register_thenLogin_thenMe_fullFlow() {
        RegisterRequest request = registerRequest("bob@example.com", "bob_builder");
        ResponseEntity<AuthResponse> registerResponse =
                restTemplate.postForEntity(url("/api/auth/register"), request, AuthResponse.class);

        assertThat(registerResponse.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(registerResponse.getBody()).isNotNull();
        assertThat(registerResponse.getBody().user().email()).isEqualTo("bob@example.com");
        String registerToken = registerResponse.getBody().accessToken();
        assertThat(registerToken).isNotBlank();

        ResponseEntity<AuthResponse> loginResponse = restTemplate.postForEntity(
                url("/api/auth/login"), new LoginRequest("bob@example.com", "password123"), AuthResponse.class);
        assertThat(loginResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        String loginToken = loginResponse.getBody().accessToken();

        ResponseEntity<UserSummaryResponse> meResponse =
                restTemplate.exchange(url("/api/auth/me"), HttpMethod.GET, authorized(loginToken), UserSummaryResponse.class);
        assertThat(meResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(meResponse.getBody().email()).isEqualTo("bob@example.com");
        assertThat(meResponse.getBody().displayName()).isEqualTo("bob_builder");
        assertThat(meResponse.getBody().role()).isEqualTo(UserRole.USER);
    }

    @Test
    void register_rejectsDuplicateEmail() {
        RegisterRequest request = registerRequest("carol@example.com", "carol");
        restTemplate.postForEntity(url("/api/auth/register"), request, AuthResponse.class);

        ResponseEntity<ProblemDetail> response =
                restTemplate.postForEntity(url("/api/auth/register"), request, ProblemDetail.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody().getProperties()).containsEntry("errorCode", "auth.email-already-used");
    }

    @Test
    void register_rejectsDuplicateUsername() {
        restTemplate.postForEntity(
                url("/api/auth/register"), registerRequest("gina@example.com", "gina"), AuthResponse.class);

        ResponseEntity<ProblemDetail> response = restTemplate.postForEntity(
                url("/api/auth/register"), registerRequest("gina2@example.com", "gina"), ProblemDetail.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody().getProperties()).containsEntry("errorCode", "auth.username-already-used");
    }

    @Test
    void login_succeedsWithUsername() {
        restTemplate.postForEntity(
                url("/api/auth/register"), registerRequest("harry@example.com", "harry"), AuthResponse.class);

        ResponseEntity<AuthResponse> response = restTemplate.postForEntity(
                url("/api/auth/login"), new LoginRequest("harry", "password123"), AuthResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().user().email()).isEqualTo("harry@example.com");
    }

    @Test
    void register_allowsOmittingOptionalFields() {
        RegisterRequest request =
                new RegisterRequest(
                        "ida@example.com", "password123", "Ida", "Nowak", "ida", null, null, null, null, null, null, null);

        ResponseEntity<AuthResponse> response =
                restTemplate.postForEntity(url("/api/auth/register"), request, AuthResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void login_rejectsWrongPassword() {
        restTemplate.postForEntity(
                url("/api/auth/register"), registerRequest("dave@example.com", "dave"), AuthResponse.class);

        ResponseEntity<ProblemDetail> response = restTemplate.postForEntity(
                url("/api/auth/login"),
                new LoginRequest("dave@example.com", "wrong-password"),
                ProblemDetail.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(response.getBody().getProperties()).containsEntry("errorCode", "auth.invalid-credentials");
    }

    @Test
    void me_rejectsMissingToken() {
        ResponseEntity<ProblemDetail> response =
                restTemplate.exchange(url("/api/auth/me"), HttpMethod.GET, HttpEntity.EMPTY, ProblemDetail.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void me_neverLeaksAnotherUsersData() {
        AuthResponse userA = restTemplate
                .postForEntity(
                        url("/api/auth/register"), registerRequest("eve@example.com", "eve"), AuthResponse.class)
                .getBody();
        AuthResponse userB = restTemplate
                .postForEntity(
                        url("/api/auth/register"), registerRequest("frank@example.com", "frank"), AuthResponse.class)
                .getBody();

        ResponseEntity<UserSummaryResponse> meAsA = restTemplate.exchange(
                url("/api/auth/me"), HttpMethod.GET, authorized(userA.accessToken()), UserSummaryResponse.class);
        ResponseEntity<UserSummaryResponse> meAsB = restTemplate.exchange(
                url("/api/auth/me"), HttpMethod.GET, authorized(userB.accessToken()), UserSummaryResponse.class);

        assertThat(meAsA.getBody().email()).isEqualTo("eve@example.com");
        assertThat(meAsB.getBody().email()).isEqualTo("frank@example.com");
        assertThat(meAsA.getBody().id()).isNotEqualTo(meAsB.getBody().id());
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
