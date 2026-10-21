package com.gymio.session;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class WorkoutSessionControllerTest {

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

    @Test
    void start_complete_cancel_delete_fullFlow() {
        String token = registerAndGetToken("rita@example.com", "Rita");
        String benchPressId = findExerciseIdByCode(token, "BENCH_PRESS");

        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Push day", null, null, List.of(new WorkoutExerciseRequest(UUID.fromString(benchPressId), 90, 4, 8, null, null)));
        WorkoutDetailResponse workout = restTemplate
                .exchange(url("/api/workouts"), HttpMethod.POST, authorized(token, workoutRequest), WorkoutDetailResponse.class)
                .getBody();

        ResponseEntity<SessionDetailResponse> started = restTemplate.exchange(
                url("/api/workout-sessions"),
                HttpMethod.POST,
                authorized(token, new StartSessionRequest(workout.id())),
                SessionDetailResponse.class);
        assertThat(started.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(started.getBody().exercises()).hasSize(1);
        assertThat(started.getBody().exercises().get(0).exerciseCode()).isEqualTo("BENCH_PRESS");
        var sessionId = started.getBody().id();

        ResponseEntity<String> secondStart = restTemplate.exchange(
                url("/api/workout-sessions"),
                HttpMethod.POST,
                authorized(token, new StartSessionRequest(workout.id())),
                String.class);
        assertThat(secondStart.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(secondStart.getBody()).contains("session.already-in-progress");

        ResponseEntity<SessionDetailResponse> completed = restTemplate.exchange(
                url("/api/workout-sessions/" + sessionId + "/complete"),
                HttpMethod.PUT,
                authorized(token),
                SessionDetailResponse.class);
        assertThat(completed.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(completed.getBody().status().toString()).isEqualTo("COMPLETED");

        ResponseEntity<String> completeAgain = restTemplate.exchange(
                url("/api/workout-sessions/" + sessionId + "/complete"), HttpMethod.PUT, authorized(token), String.class);
        assertThat(completeAgain.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        ResponseEntity<Void> deleted = restTemplate.exchange(
                url("/api/workout-sessions/" + sessionId), HttpMethod.DELETE, authorized(token), Void.class);
        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        ResponseEntity<String> afterDelete = restTemplate.exchange(
                url("/api/workout-sessions/" + sessionId), HttpMethod.GET, authorized(token), String.class);
        assertThat(afterDelete.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void session_neverVisibleToAnotherUser() {
        String tokenA = registerAndGetToken("sam@example.com", "Sam");
        String tokenB = registerAndGetToken("tara@example.com", "Tara");
        String benchPressId = findExerciseIdByCode(tokenA, "BENCH_PRESS");

        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Push day", null, null, List.of(new WorkoutExerciseRequest(UUID.fromString(benchPressId), null, null, null, null, null)));
        WorkoutDetailResponse workout = restTemplate
                .exchange(url("/api/workouts"), HttpMethod.POST, authorized(tokenA, workoutRequest), WorkoutDetailResponse.class)
                .getBody();

        SessionDetailResponse session = restTemplate
                .exchange(
                        url("/api/workout-sessions"),
                        HttpMethod.POST,
                        authorized(tokenA, new StartSessionRequest(workout.id())),
                        SessionDetailResponse.class)
                .getBody();

        ResponseEntity<String> otherUserView = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id()), HttpMethod.GET, authorized(tokenB), String.class);
        assertThat(otherUserView.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    private String findExerciseIdByCode(String token, String code) {
        ResponseEntity<Map> response =
                restTemplate.exchange(url("/api/exercises?size=50"), HttpMethod.GET, authorized(token), Map.class);
        List<Map<String, Object>> content = (List<Map<String, Object>>) response.getBody().get("content");
        return content.stream()
                .filter(e -> code.equals(e.get("code")))
                .map(e -> (String) e.get("id"))
                .findFirst()
                .orElseThrow();
    }

    private String registerAndGetToken(String email, String displayName) {
        AuthResponse response = restTemplate
                .postForEntity(url("/api/auth/register"), new RegisterRequest(email, "password123", "Test", "User", displayName, null, null, null, null, null, null, null), AuthResponse.class)
                .getBody();
        return response.accessToken();
    }

    private HttpEntity<Void> authorized(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return new HttpEntity<>(headers);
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
