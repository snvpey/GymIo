package com.gymio.session;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.common.enums.Equipment;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.SetResponse;
import com.gymio.session.dto.StartSessionRequest;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SetControllerTest {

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
    void create_update_delete_fullFlow_onPullUp() {
        String token = registerAndGetToken("uma@example.com", "Uma");
        String pullUpId = findExerciseIdByCode(token, "PULL_UP");

        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Pull day", null, null, List.of(new WorkoutExerciseRequest(UUID.fromString(pullUpId), null, null, null, null, null)));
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

        ResponseEntity<SetResponse> created = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets"),
                HttpMethod.POST,
                authorized(token, new CreateSetRequest(10, null, null, null)),
                SetResponse.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(created.getBody().externalLoadKg()).isEqualTo(BigDecimal.ZERO);
        var setId = created.getBody().id();

        ResponseEntity<SessionDetailResponse> detail = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id()), HttpMethod.GET, authorized(token), SessionDetailResponse.class);
        assertThat(detail.getBody().exercises().get(0).sets()).hasSize(1);

        ResponseEntity<SetResponse> updated = restTemplate.exchange(
                url("/api/sets/" + setId),
                HttpMethod.PUT,
                authorized(token, new CreateSetRequest(12, null, null, null)),
                SetResponse.class);
        assertThat(updated.getBody().repetitions()).isEqualTo(12);

        ResponseEntity<Void> deleted =
                restTemplate.exchange(url("/api/sets/" + setId), HttpMethod.DELETE, authorized(token), Void.class);
        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        ResponseEntity<SessionDetailResponse> detailAfterDelete = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id()), HttpMethod.GET, authorized(token), SessionDetailResponse.class);
        assertThat(detailAfterDelete.getBody().exercises().get(0).sets()).isEmpty();
    }

    @Test
    void create_rejectsInvalidCombination() {
        String token = registerAndGetToken("vic@example.com", "Vic");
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

        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets"),
                HttpMethod.POST,
                authorized(token, new CreateSetRequest(10, 30, null, null)),
                String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody()).contains("set.invalid-combination");
    }

    @Test
    void create_replayWithSameClientRequestId_returnsExistingSetWithoutDuplicate() {
        String token = registerAndGetToken("wes@example.com", "Wes");
        // Any exercise that accepts weighted reps: the seeded codes (PULL_UP, BENCH_PRESS...) can be
        // removed by migration 020 on a fresh database, this test should not depend on them.
        String exerciseId = findAnyExerciseIdWithProfile(token, "WEIGHTED_REPS");

        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Offline day",
                null,
                null,
                List.of(new WorkoutExerciseRequest(UUID.fromString(exerciseId), null, null, null, null, null)));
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
        String setsUrl = url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets");

        UUID clientRequestId = UUID.randomUUID();
        var request = new CreateSetRequest(10, null, new BigDecimal("40"), null, clientRequestId, java.time.Instant.now());

        ResponseEntity<SetResponse> first =
                restTemplate.exchange(setsUrl, HttpMethod.POST, authorized(token, request), SetResponse.class);
        ResponseEntity<SetResponse> replay =
                restTemplate.exchange(setsUrl, HttpMethod.POST, authorized(token, request), SetResponse.class);

        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(replay.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(replay.getBody().id()).isEqualTo(first.getBody().id());

        ResponseEntity<SessionDetailResponse> detail = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id()), HttpMethod.GET, authorized(token), SessionDetailResponse.class);
        assertThat(detail.getBody().exercises().get(0).sets()).hasSize(1);
    }

    @Test
    void create_withEquipment_persistsAndReturnsIt_andRejectsCountWithoutEquipment() {
        String token = registerAndGetToken("xena@example.com", "Xena");
        String exerciseId = findAnyExerciseIdWithProfile(token, "WEIGHTED_REPS");

        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Equipment day",
                null,
                null,
                List.of(new WorkoutExerciseRequest(UUID.fromString(exerciseId), null, null, null, null, null)));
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
        String setsUrl = url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets");

        var withEquipment =
                new CreateSetRequest(10, null, new BigDecimal("20"), null, null, null, Equipment.DUMBBELL, 2);
        ResponseEntity<SetResponse> created =
                restTemplate.exchange(setsUrl, HttpMethod.POST, authorized(token, withEquipment), SetResponse.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(created.getBody().equipment()).isEqualTo(Equipment.DUMBBELL);
        assertThat(created.getBody().equipmentCount()).isEqualTo(2);

        ResponseEntity<SessionDetailResponse> detail = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id()), HttpMethod.GET, authorized(token), SessionDetailResponse.class);
        SetResponse stored = detail.getBody().exercises().get(0).sets().get(0);
        assertThat(stored.equipment()).isEqualTo(Equipment.DUMBBELL);
        assertThat(stored.equipmentCount()).isEqualTo(2);

        var countOnly = new CreateSetRequest(10, null, new BigDecimal("20"), null, null, null, null, 2);
        ResponseEntity<String> rejected =
                restTemplate.exchange(setsUrl, HttpMethod.POST, authorized(token, countOnly), String.class);
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(rejected.getBody()).contains("set.equipment-count-without-equipment");

        var zeroCount = new CreateSetRequest(10, null, new BigDecimal("20"), null, null, null, Equipment.DUMBBELL, 0);
        ResponseEntity<String> invalid =
                restTemplate.exchange(setsUrl, HttpMethod.POST, authorized(token, zeroCount), String.class);
        assertThat(invalid.getStatusCode().is4xxClientError()).isTrue();
    }

    private String findAnyExerciseIdWithProfile(String token, String measurementProfile) {
        ResponseEntity<Map> response = restTemplate.exchange(
                url("/api/exercises?measurementProfile=" + measurementProfile + "&size=1"),
                HttpMethod.GET,
                authorized(token),
                Map.class);
        List<Map<String, Object>> content = (List<Map<String, Object>>) response.getBody().get("content");
        return (String) content.get(0).get("id");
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
                .postForEntity(url("/api/auth/register"), new RegisterRequest(email, "password123", "Test", "User", displayName, null, null, null, null, null, null), AuthResponse.class)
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
