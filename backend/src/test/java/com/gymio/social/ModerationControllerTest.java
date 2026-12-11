package com.gymio.social;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.common.enums.UserRole;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.social.dto.PublicProfileSettingsRequest;
import com.gymio.support.LegacyExerciseFixtures;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Review of reported comments (GYM-179): hidden from 3 reports, admin deletes or dismisses. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ModerationControllerTest {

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

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void commentReportedThreeTimes_isHeldForReview_thenDismissedOrDeletedByAnAdmin() throws Exception {
        String owner = register("mod-owner@example.com", "ModOwner").accessToken();
        String author = register("mod-author@example.com", "ModAuthor").accessToken();
        List<String> reporters = List.of(
                register("mod-r1@example.com", "ModR1").accessToken(),
                register("mod-r2@example.com", "ModR2").accessToken(),
                register("mod-r3@example.com", "ModR3").accessToken());
        UUID sessionId = sharedSession(owner, "ModOwner", author, reporters);
        String commentsPath = "/api/social/sessions/" + sessionId + "/comments";
        String commentId = json(call(author, HttpMethod.POST, commentsPath, Map.of("body", "Pub"))).get("id").asText();

        for (String reporter : reporters) {
            assertThat(call(reporter, HttpMethod.POST, commentsPath + "/" + commentId + "/report", Map.of("reason", "spam"))
                            .getStatusCode())
                    .isEqualTo(HttpStatus.NO_CONTENT);
        }
        // Held for review: hidden for the owner who did not report it, still visible to its author.
        assertThat(json(call(owner, HttpMethod.GET, commentsPath, null))).isEmpty();
        assertThat(json(call(author, HttpMethod.GET, commentsPath, null))).hasSize(1);

        assertThat(call(owner, HttpMethod.GET, "/api/admin/comment-reports", null).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);

        String admin = adminToken("mod-admin@example.com", "ModAdmin");
        JsonNode reports = json(call(admin, HttpMethod.GET, "/api/admin/comment-reports", null));
        assertThat(reports).hasSize(1);
        assertThat(reports.get(0).get("commentId").asText()).isEqualTo(commentId);
        assertThat(reports.get(0).get("authorUsername").asText()).isEqualTo("ModAuthor");
        assertThat(reports.get(0).get("reportsCount").asLong()).isEqualTo(3);
        assertThat(reports.get(0).get("reasons")).hasSize(3);

        assertThat(call(admin, HttpMethod.POST, "/api/admin/comment-reports/" + commentId + "/dismiss", null).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(json(call(owner, HttpMethod.GET, commentsPath, null))).hasSize(1);
        assertThat(json(call(admin, HttpMethod.GET, "/api/admin/comment-reports", null))).isEmpty();

        call(reporters.get(0), HttpMethod.POST, commentsPath + "/" + commentId + "/report", Map.of());
        assertThat(call(admin, HttpMethod.DELETE, "/api/admin/comment-reports/" + commentId, null).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(json(call(author, HttpMethod.GET, commentsPath, null))).isEmpty();
        assertThat(jdbcTemplate.queryForObject("select count(*) from comment_reports", Integer.class)).isZero();
    }

    private UUID sharedSession(String ownerToken, String ownerName, String author, List<String> others) {
        call(ownerToken, HttpMethod.PUT, "/api/users/me/public-profile", new PublicProfileSettingsRequest(true, false, false, false, true));
        call(author, HttpMethod.POST, "/api/social/follows?username=" + ownerName, null);
        others.forEach(token -> call(token, HttpMethod.POST, "/api/social/follows?username=" + ownerName, null));
        String benchPressId = LegacyExerciseFixtures.idOf(jdbcTemplate, "BENCH_PRESS");
        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Push day",
                null,
                null,
                List.of(new WorkoutExerciseRequest(UUID.fromString(benchPressId), null, null, null, null, null)));
        WorkoutDetailResponse workout = restTemplate
                .exchange(url("/api/workouts"), HttpMethod.POST, authorized(ownerToken, workoutRequest), WorkoutDetailResponse.class)
                .getBody();
        SessionDetailResponse session = restTemplate
                .exchange(
                        url("/api/workout-sessions"),
                        HttpMethod.POST,
                        authorized(ownerToken, new StartSessionRequest(workout.id())),
                        SessionDetailResponse.class)
                .getBody();
        var sessionExerciseId = session.exercises().get(0).sessionExerciseId();
        restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets"),
                HttpMethod.POST,
                authorized(ownerToken, new CreateSetRequest(5, null, new BigDecimal("60"), null)),
                Object.class);
        call(ownerToken, HttpMethod.PUT, "/api/workout-sessions/" + session.id() + "/complete", Map.of());
        return session.id();
    }

    private String adminToken(String email, String displayName) {
        AuthResponse registered = register(email, displayName);
        User user = userRepository.findById(registered.user().id()).orElseThrow();
        user.setRole(UserRole.ADMIN);
        userRepository.save(user);
        // The ADMIN claim is only in a token issued after the role change.
        return restTemplate
                .postForEntity(url("/api/auth/login"), new LoginRequest(email, "password123"), AuthResponse.class)
                .getBody()
                .accessToken();
    }

    private AuthResponse register(String email, String displayName) {
        return restTemplate
                .postForEntity(
                        url("/api/auth/register"),
                        new RegisterRequest(
                                email, "password123", "Test", "User", displayName, null, null, null, null, null, null, null),
                        AuthResponse.class)
                .getBody();
    }

    private ResponseEntity<String> call(String token, HttpMethod method, String path, Object body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        if (body != null) {
            headers.setContentType(MediaType.APPLICATION_JSON);
        }
        return restTemplate.exchange(url(path), method, new HttpEntity<>(body, headers), String.class);
    }

    private JsonNode json(ResponseEntity<String> response) throws Exception {
        assertThat(response.getStatusCode().is2xxSuccessful()).as(response.getBody()).isTrue();
        return objectMapper.readTree(response.getBody());
    }

    private <T> HttpEntity<T> authorized(String token, T body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return new HttpEntity<>(body, headers);
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }
}
