package com.gymio.fonte;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.support.LegacyExerciseFixtures;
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
import org.springframework.core.ParameterizedTypeReference;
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

/**
 * GYM-215: Fonte earned by a completed session (+10, shown on the end screen) and a post (+5),
 * taken back when they are deleted, capped at 50 a day, visible on the profile, in the export.
 */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class FonteControllerTest {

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

    @Test
    void sessionAndPost_earnFonte_andTakeItBackWhenDeleted() {
        String token = registerAndGetToken("fonte-a@example.com", "FonteA");
        String viewer = registerAndGetToken("fonte-b@example.com", "FonteB");
        assertThat(me(token)).containsEntry("total", 0).containsEntry("dailyCap", 50);

        Map<String, Object> completed = completeSession(token);
        assertThat(completed).containsEntry("fonteEarned", 10);
        String sessionId = (String) completed.get("id");
        assertThat(me(token)).containsEntry("total", 10).containsEntry("earnedToday", 10);

        String postId = createPost(token, "Première note");
        assertThat(me(token)).containsEntry("total", 15);

        // The total is on the profile seen by others (public by default, GYM-231).
        assertThat(profile(viewer, "FonteA")).containsEntry("fonte", 15);
        // And in the export.
        Map<String, Object> export = call(token, HttpMethod.GET, "/api/privacy/export");
        assertThat((List<?>) export.get("fonte")).hasSize(2);

        call(token, HttpMethod.DELETE, "/api/posts/" + postId);
        assertThat(me(token)).containsEntry("total", 10);
        call(token, HttpMethod.DELETE, "/api/workout-sessions/" + sessionId);
        assertThat(me(token)).containsEntry("total", 0);
    }

    @Test
    void dailyCap_stopsTheGainsAtFifty() {
        String token = registerAndGetToken("fonte-c@example.com", "FonteC");
        for (int i = 0; i < 11; i++) {
            createPost(token, "Note " + i);
        }
        assertThat(me(token)).containsEntry("total", 50).containsEntry("earnedToday", 50);
        assertThat(completeSession(token)).containsEntry("fonteEarned", 0);
        assertThat(jdbcTemplate.queryForObject(
                        "select count(*) from fonte_entries f join users u on u.id = f.user_id where u.display_name = 'FonteC'",
                        Long.class))
                .isEqualTo(10L);
    }

    @Test
    void fonteRequiresASignedInUser() {
        ResponseEntity<String> response = restTemplate.getForEntity(url("/api/fonte/me"), String.class);
        assertThat(response.getStatusCode().value()).isIn(401, 403);
    }

    private Map<String, Object> me(String token) {
        return call(token, HttpMethod.GET, "/api/fonte/me");
    }

    private Map<String, Object> profile(String token, String username) {
        return call(token, HttpMethod.GET, "/api/profiles/by-username?username=" + username);
    }

    private Map<String, Object> call(String token, HttpMethod method, String path) {
        ResponseEntity<Map<String, Object>> response =
                restTemplate.exchange(url(path), method, authorized(token, null), new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        return response.getBody();
    }

    private String createPost(String token, String body) {
        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url("/api/posts"),
                HttpMethod.POST,
                authorized(token, Map.of("type", "NOTE", "body", body)),
                new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) response.getBody().get("id");
    }

    private Map<String, Object> completeSession(String token) {
        String benchPressId = LegacyExerciseFixtures.idOf(jdbcTemplate, "BENCH_PRESS");
        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Push day",
                null,
                null,
                List.of(new WorkoutExerciseRequest(UUID.fromString(benchPressId), null, null, null, null, null)));
        WorkoutDetailResponse workout = restTemplate
                .exchange(url("/api/workouts"), HttpMethod.POST, authorized(token, workoutRequest), WorkoutDetailResponse.class)
                .getBody();
        SessionDetailResponse session = restTemplate
                .exchange(
                        url("/api/workout-sessions"),
                        HttpMethod.POST,
                        authorized(token, new StartSessionRequest(workout.id())),
                        SessionDetailResponse.class)
                .getBody();
        var sessionExerciseId = session.exercises().get(0).sessionExerciseId();
        restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets"),
                HttpMethod.POST,
                authorized(token, new CreateSetRequest(5, null, new BigDecimal("80"), null)),
                Object.class);
        return call(token, HttpMethod.PUT, "/api/workout-sessions/" + session.id() + "/complete");
    }

    private String registerAndGetToken(String email, String displayName) {
        AuthResponse response = restTemplate
                .postForEntity(
                        url("/api/auth/register"),
                        new RegisterRequest(
                                email, "password123", "Test", "User", displayName, null, null, null, null, null, null, null),
                        AuthResponse.class)
                .getBody();
        return response.accessToken();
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
