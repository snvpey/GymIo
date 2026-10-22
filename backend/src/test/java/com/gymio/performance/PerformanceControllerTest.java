package com.gymio.performance;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.common.enums.ExperienceLevel;
import com.gymio.performance.dto.ExerciseLevelResponse;
import com.gymio.performance.dto.PersonalRecordsResponse;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.user.dto.BodyMeasurementRequest;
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

@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PerformanceControllerTest {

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
    void records_and_lastPerformance_reflectRecordedSets() {
        String token = registerAndGetToken("will@example.com", "Will");
        String benchPressId = findExerciseIdByCode(token, "BENCH_PRESS");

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
                authorized(token, new CreateSetRequest(10, null, new BigDecimal("50"), null)),
                Object.class);
        restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets"),
                HttpMethod.POST,
                authorized(token, new CreateSetRequest(5, null, new BigDecimal("80"), null)),
                Object.class);

        ResponseEntity<PersonalRecordsResponse> records = restTemplate.exchange(
                url("/api/performance/exercises/" + benchPressId + "/records"),
                HttpMethod.GET,
                authorized(token),
                PersonalRecordsResponse.class);
        assertThat(records.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(records.getBody().maxExternalLoadKg()).isEqualByComparingTo("80");
        assertThat(records.getBody().maxRepetitions()).isEqualTo(10);

        ResponseEntity<Map> last = restTemplate.exchange(
                url("/api/performance/exercises/" + benchPressId + "/last"), HttpMethod.GET, authorized(token), Map.class);
        assertThat(last.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(((List<?>) last.getBody().get("sets"))).hasSize(2);
    }

    @Test
    void exerciseLevel_isComputedFromSetsAndBodyWeight() {
        String token = registerAndGetToken("lea@example.com", "Lea");
        String benchPressId = findExerciseIdByCode(token, "BENCH_PRESS");

        ResponseEntity<ExerciseLevelResponse> before = restTemplate.exchange(
                url("/api/performance/exercises/" + benchPressId + "/level"),
                HttpMethod.GET,
                authorized(token),
                ExerciseLevelResponse.class);
        assertThat(before.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(before.getBody().level()).isNull();
        assertThat(before.getBody().unavailableReason()).isEqualTo(ExerciseLevelUnavailableReason.NO_DATA);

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
                authorized(token, new CreateSetRequest(1, null, new BigDecimal("80"), null)),
                Object.class);

        ResponseEntity<ExerciseLevelResponse> withoutWeight = restTemplate.exchange(
                url("/api/performance/exercises/" + benchPressId + "/level"),
                HttpMethod.GET,
                authorized(token),
                ExerciseLevelResponse.class);
        assertThat(withoutWeight.getBody().unavailableReason())
                .isEqualTo(ExerciseLevelUnavailableReason.BODY_WEIGHT_REQUIRED);

        // KAN-106: recording a body measurement requires the BODY_DATA consent.
        restTemplate.exchange(
                url("/api/privacy/consents/BODY_DATA"),
                HttpMethod.PUT,
                authorized(token, Map.of("granted", true)),
                String.class);
        ResponseEntity<Object> recorded = restTemplate.exchange(
                url("/api/users/me/body-measurements"),
                HttpMethod.POST,
                authorized(token, new BodyMeasurementRequest(new BigDecimal("80"), null, null, null, null)),
                Object.class);
        assertThat(recorded.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<ExerciseLevelResponse> level = restTemplate.exchange(
                url("/api/performance/exercises/" + benchPressId + "/level"),
                HttpMethod.GET,
                authorized(token),
                ExerciseLevelResponse.class);
        // 1RM 80 kg / 80 kg = 1.00 -> INTERMEDIATE on the bench press
        assertThat(level.getBody().level()).isEqualTo(ExperienceLevel.INTERMEDIATE);
        assertThat(level.getBody().basis()).isEqualTo(ExerciseLevelBasis.RELATIVE_STRENGTH);
        assertThat(level.getBody().sessionCount()).isEqualTo(1);

        ResponseEntity<ExerciseLevelResponse[]> levels = restTemplate.exchange(
                url("/api/performance/exercises/levels"), HttpMethod.GET, authorized(token), ExerciseLevelResponse[].class);
        assertThat(levels.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(levels.getBody()).hasSize(1);
        assertThat(levels.getBody()[0].exerciseCode()).isEqualTo("BENCH_PRESS");
        assertThat(levels.getBody()[0].level()).isEqualTo(ExperienceLevel.INTERMEDIATE);
    }

    private String findExerciseIdByCode(String token, String code) {
        // The catalog holds ~1,000 OpenGym exercises since 017, so a paged API call no longer
        // finds the hand-seeded codes reliably. Exercise codes are unique: read the id directly.
        return jdbcTemplate.queryForObject(
                "SELECT CAST(id AS varchar) FROM exercises WHERE code = ?", String.class, code);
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
