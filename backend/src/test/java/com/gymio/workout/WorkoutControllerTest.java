package com.gymio.workout;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
import java.util.List;
import java.util.Map;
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
class WorkoutControllerTest {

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
    void createGetUpdateDelete_fullFlow() {
        String token = registerAndGetToken("owen@example.com", "Owen");
        String benchPressId = findExerciseIdByCode(token, "BENCH_PRESS");
        String squatId = findExerciseIdByCode(token, "SQUAT");

        var createRequest = new CreateOrUpdateWorkoutRequest(
                "Push day",
                "Haut du corps",
                45,
                List.of(new WorkoutExerciseRequest(java.util.UUID.fromString(benchPressId), 90, 4, 8, null, null)));

        ResponseEntity<WorkoutDetailResponse> created = restTemplate.exchange(
                url("/api/workouts"), HttpMethod.POST, authorized(token, createRequest), WorkoutDetailResponse.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(created.getBody().targetedMuscleCodes()).contains("CHEST");
        var workoutId = created.getBody().id();

        var updateRequest = new CreateOrUpdateWorkoutRequest(
                "Push day v2",
                "Modifié",
                50,
                List.of(new WorkoutExerciseRequest(java.util.UUID.fromString(squatId), 120, 5, 5, null, null)));
        ResponseEntity<WorkoutDetailResponse> updated = restTemplate.exchange(
                url("/api/workouts/" + workoutId), HttpMethod.PUT, authorized(token, updateRequest), WorkoutDetailResponse.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(updated.getBody().name()).isEqualTo("Push day v2");
        assertThat(updated.getBody().exercises()).hasSize(1);
        assertThat(updated.getBody().targetedMuscleCodes()).contains("QUADRICEPS");

        ResponseEntity<Void> deleted =
                restTemplate.exchange(url("/api/workouts/" + workoutId), HttpMethod.DELETE, authorized(token), Void.class);
        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        ResponseEntity<String> afterDelete =
                restTemplate.exchange(url("/api/workouts/" + workoutId), HttpMethod.GET, authorized(token), String.class);
        assertThat(afterDelete.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void workout_neverVisibleToAnotherUser() {
        String tokenA = registerAndGetToken("penny@example.com", "Penny");
        String tokenB = registerAndGetToken("quinn@example.com", "Quinn");
        String benchPressId = findExerciseIdByCode(tokenA, "BENCH_PRESS");

        var request = new CreateOrUpdateWorkoutRequest(
                "Secret de Penny",
                null,
                null,
                List.of(new WorkoutExerciseRequest(java.util.UUID.fromString(benchPressId), null, null, null, null, null)));
        ResponseEntity<WorkoutDetailResponse> created = restTemplate.exchange(
                url("/api/workouts"), HttpMethod.POST, authorized(tokenA, request), WorkoutDetailResponse.class);
        var workoutId = created.getBody().id();

        ResponseEntity<String> otherUserView =
                restTemplate.exchange(url("/api/workouts/" + workoutId), HttpMethod.GET, authorized(tokenB), String.class);
        assertThat(otherUserView.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    private String findExerciseIdByCode(String token, String code) {
        ResponseEntity<Map> response = restTemplate.exchange(
                url("/api/exercises?size=50"), HttpMethod.GET, authorized(token), Map.class);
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
