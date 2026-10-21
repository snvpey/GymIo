package com.gymio.statistics;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.statistics.dto.MuscleStatisticsResponse;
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
class StatisticsControllerTest {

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
    void muscleStatistics_reflectsRealizedSetsOnly() {
        String token = registerAndGetToken("xena@example.com", "Xena");
        String benchPressId = findExerciseIdByCode(token, "BENCH_PRESS");
        String squatId = findExerciseIdByCode(token, "SQUAT");

        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Full body",
                null,
                null,
                List.of(
                        new WorkoutExerciseRequest(UUID.fromString(benchPressId), null, null, null, null, null),
                        new WorkoutExerciseRequest(UUID.fromString(squatId), null, null, null, null, null)));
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
        // Only record a set on Bench Press — Squat stays "planned but not performed".
        var benchSessionExerciseId = session.exercises().stream()
                .filter(e -> e.exerciseCode().equals("BENCH_PRESS"))
                .findFirst()
                .orElseThrow()
                .sessionExerciseId();
        restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/session-exercises/" + benchSessionExerciseId + "/sets"),
                HttpMethod.POST,
                authorized(token, new CreateSetRequest(10, null, java.math.BigDecimal.TEN, null)),
                Object.class);

        ResponseEntity<MuscleStatisticsResponse[]> response = restTemplate.exchange(
                url("/api/statistics/muscles"), HttpMethod.GET, authorized(token), MuscleStatisticsResponse[].class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<String> muscleCodes = List.of(response.getBody()).stream().map(MuscleStatisticsResponse::muscleCode).toList();
        assertThat(muscleCodes).contains("CHEST").doesNotContain("QUADRICEPS");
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
