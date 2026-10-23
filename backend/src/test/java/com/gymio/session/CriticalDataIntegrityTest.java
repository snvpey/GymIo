package com.gymio.session;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.performance.dto.PersonalRecordsResponse;
import com.gymio.privacy.dto.ConsentUpdateRequest;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.SetResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.statistics.dto.MuscleStatisticsResponse;
import com.gymio.support.LegacyExerciseFixtures;
import com.gymio.user.dto.BodyMeasurementRequest;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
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

/**
 * KAN-101: the five critical data cases, end to end through the API on a real database.
 * <ol>
 *   <li>a planned but unperformed exercise is never counted as performed;</li>
 *   <li>the estimated total load = body weight at the set + external load;</li>
 *   <li>deleting a set removes it from the session and from the totals;</li>
 *   <li>records are recalculated when the best set is deleted;</li>
 *   <li>user B can neither read nor change anything of user A.</li>
 * </ol>
 */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CriticalDataIntegrityTest {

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
    void case1_plannedButUnperformedExercise_isNotCountedAsPerformed() {
        String token = registerAndGetToken("critical-1@example.com", "Critical1");
        UUID bench = exerciseId("BENCH_PRESS");
        UUID squat = exerciseId("SQUAT");
        SessionDetailResponse session = startSession(token, bench, squat);

        addSet(token, session, 0, new CreateSetRequest(8, null, new BigDecimal("60"), null));
        complete(token, session);

        SessionDetailResponse detail = getSession(token, session.id());
        assertThat(detail.exercises()).hasSize(2);
        assertThat(detail.exercises().get(1).exerciseId()).isEqualTo(squat);
        assertThat(detail.exercises().get(1).sets()).isEmpty();

        PersonalRecordsResponse squatRecords = records(token, squat);
        assertThat(squatRecords.maxExternalLoadKg()).isNull();
        assertThat(squatRecords.maxRepetitions()).isNull();
        ResponseEntity<String> lastSquat = restTemplate.exchange(
                url("/api/performance/exercises/" + squat + "/last"), HttpMethod.GET, authorized(token), String.class);
        assertThat(lastSquat.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(lastSquat.getBody()).isNullOrEmpty();

        List<String> workedMuscles = muscleStatistics(token).stream()
                .filter(stat -> stat.setsCount() > 0)
                .map(MuscleStatisticsResponse::muscleCode)
                .toList();
        assertThat(workedMuscles).contains("CHEST").doesNotContain("QUADRICEPS");
    }

    @Test
    void case2_totalLoad_isBodyWeightAtSetPlusExternalLoad() {
        String token = registerAndGetToken("critical-2@example.com", "Critical2");
        grantBodyData(token);
        recordWeight(token, "72.5");
        SessionDetailResponse session = startSession(token, exerciseId("PULL_UP"));

        SetResponse weighted = addSet(token, session, 0, new CreateSetRequest(6, null, new BigDecimal("10"), null));
        SetResponse bodyweightOnly = addSet(token, session, 0, new CreateSetRequest(10, null, null, null));

        assertThat(weighted.bodyWeightAtSetKg()).isEqualByComparingTo("72.5");
        assertThat(weighted.externalLoadKg()).isEqualByComparingTo("10");
        assertThat(weighted.estimatedTotalLoadKg()).isEqualByComparingTo("82.5");
        assertThat(bodyweightOnly.externalLoadKg()).isEqualByComparingTo("0");
        assertThat(bodyweightOnly.estimatedTotalLoadKg()).isEqualByComparingTo("72.5");

        // A later weigh-in never rewrites the weight frozen on past sets.
        recordWeight(token, "80");
        SetResponse stored = getSession(token, session.id()).exercises().get(0).sets().get(0);
        assertThat(stored.bodyWeightAtSetKg()).isEqualByComparingTo("72.5");
        assertThat(stored.estimatedTotalLoadKg()).isEqualByComparingTo("82.5");
    }

    @Test
    void case3_deletingASet_removesItFromTheSessionAndTheTotals() {
        String token = registerAndGetToken("critical-3@example.com", "Critical3");
        UUID bench = exerciseId("BENCH_PRESS");
        SessionDetailResponse session = startSession(token, bench);
        addSet(token, session, 0, new CreateSetRequest(10, null, new BigDecimal("50"), null));
        SetResponse second = addSet(token, session, 0, new CreateSetRequest(8, null, new BigDecimal("60"), null));
        addSet(token, session, 0, new CreateSetRequest(6, null, new BigDecimal("70"), null));
        BigDecimal volumeBefore = sessionVolume(getSession(token, session.id()));

        ResponseEntity<Void> deleted = restTemplate.exchange(
                url("/api/sets/" + second.id()), HttpMethod.DELETE, authorized(token), Void.class);

        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        SessionDetailResponse after = getSession(token, session.id());
        List<SetResponse> sets = after.exercises().get(0).sets();
        assertThat(sets).hasSize(2).extracting(SetResponse::id).doesNotContain(second.id());
        assertThat(sessionVolume(after)).isEqualByComparingTo(volumeBefore.subtract(new BigDecimal("480")));
        Integer stored = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM sets WHERE id = ?", Integer.class, second.id());
        assertThat(stored).isZero();
    }

    @Test
    void case4_recordsAreRecalculatedWhenTheBestSetIsDeleted() {
        String token = registerAndGetToken("critical-4@example.com", "Critical4");
        UUID bench = exerciseId("BENCH_PRESS");
        SessionDetailResponse session = startSession(token, bench);
        addSet(token, session, 0, new CreateSetRequest(12, null, new BigDecimal("50"), null));
        SetResponse best = addSet(token, session, 0, new CreateSetRequest(3, null, new BigDecimal("90"), null));

        PersonalRecordsResponse before = records(token, bench);
        assertThat(before.maxExternalLoadKg()).isEqualByComparingTo("90");

        restTemplate.exchange(url("/api/sets/" + best.id()), HttpMethod.DELETE, authorized(token), Void.class);

        PersonalRecordsResponse after = records(token, bench);
        assertThat(after.maxExternalLoadKg()).isEqualByComparingTo("50");
        assertThat(after.maxRepetitions()).isEqualTo(12);
        assertThat(after.maxEstimatedOneRepMaxKg()).isLessThan(before.maxEstimatedOneRepMaxKg());
    }

    @Test
    void case5_userB_cannotReadNorChangeUserAData() {
        String tokenA = registerAndGetToken("critical-5a@example.com", "Critical5A");
        String tokenB = registerAndGetToken("critical-5b@example.com", "Critical5B");
        UUID bench = exerciseId("BENCH_PRESS");
        SessionDetailResponse sessionA = startSession(tokenA, bench);
        SetResponse setA = addSet(tokenA, sessionA, 0, new CreateSetRequest(10, null, new BigDecimal("50"), null));
        UUID sessionExerciseA = sessionA.exercises().get(0).sessionExerciseId();

        assertThat(status(tokenB, HttpMethod.GET, "/api/workout-sessions/" + sessionA.id(), null)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(status(tokenB, HttpMethod.GET, "/api/workouts/" + sessionA.workoutId(), null)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(status(
                        tokenB,
                        HttpMethod.POST,
                        "/api/workout-sessions/" + sessionA.id() + "/session-exercises/" + sessionExerciseA + "/sets",
                        new CreateSetRequest(1, null, new BigDecimal("500"), null)))
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(status(tokenB, HttpMethod.PUT, "/api/sets/" + setA.id(), new CreateSetRequest(1, null, new BigDecimal("500"), null)))
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(status(tokenB, HttpMethod.DELETE, "/api/sets/" + setA.id(), null)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(status(tokenB, HttpMethod.PUT, "/api/workout-sessions/" + sessionA.id() + "/complete", null))
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(status(tokenB, HttpMethod.DELETE, "/api/workout-sessions/" + sessionA.id(), null)).isEqualTo(HttpStatus.NOT_FOUND);

        // B's own views never show A's data.
        assertThat(records(tokenB, bench).maxExternalLoadKg()).isNull();
        // A's data is untouched.
        List<SetResponse> setsA = getSession(tokenA, sessionA.id()).exercises().get(0).sets();
        assertThat(setsA).hasSize(1);
        assertThat(setsA.get(0).externalLoadKg()).isEqualByComparingTo("50");
    }

    private static BigDecimal sessionVolume(SessionDetailResponse session) {
        return session.exercises().stream()
                .flatMap(exercise -> exercise.sets().stream())
                .map(set -> set.externalLoadKg().multiply(BigDecimal.valueOf(set.repetitions())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private UUID exerciseId(String code) {
        return UUID.fromString(LegacyExerciseFixtures.idOf(jdbcTemplate, code));
    }

    private SessionDetailResponse startSession(String token, UUID... exerciseIds) {
        List<WorkoutExerciseRequest> exercises = Arrays.stream(exerciseIds)
                .map(id -> new WorkoutExerciseRequest(id, null, null, null, null, null))
                .toList();
        WorkoutDetailResponse workout = restTemplate
                .exchange(
                        url("/api/workouts"),
                        HttpMethod.POST,
                        authorized(token, new CreateOrUpdateWorkoutRequest("Critical", null, null, exercises)),
                        WorkoutDetailResponse.class)
                .getBody();
        return restTemplate
                .exchange(
                        url("/api/workout-sessions"),
                        HttpMethod.POST,
                        authorized(token, new StartSessionRequest(workout.id())),
                        SessionDetailResponse.class)
                .getBody();
    }

    private SetResponse addSet(String token, SessionDetailResponse session, int exerciseIndex, CreateSetRequest request) {
        UUID sessionExerciseId = session.exercises().get(exerciseIndex).sessionExerciseId();
        ResponseEntity<SetResponse> response = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets"),
                HttpMethod.POST,
                authorized(token, request),
                SetResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    private void complete(String token, SessionDetailResponse session) {
        assertThat(status(token, HttpMethod.PUT, "/api/workout-sessions/" + session.id() + "/complete", null))
                .isEqualTo(HttpStatus.OK);
    }

    private SessionDetailResponse getSession(String token, UUID sessionId) {
        return restTemplate
                .exchange(url("/api/workout-sessions/" + sessionId), HttpMethod.GET, authorized(token), SessionDetailResponse.class)
                .getBody();
    }

    private PersonalRecordsResponse records(String token, UUID exerciseId) {
        return restTemplate
                .exchange(
                        url("/api/performance/exercises/" + exerciseId + "/records"),
                        HttpMethod.GET,
                        authorized(token),
                        PersonalRecordsResponse.class)
                .getBody();
    }

    private List<MuscleStatisticsResponse> muscleStatistics(String token) {
        MuscleStatisticsResponse[] body = restTemplate
                .exchange(url("/api/statistics/muscles"), HttpMethod.GET, authorized(token), MuscleStatisticsResponse[].class)
                .getBody();
        return body == null ? List.of() : List.of(body);
    }

    private void grantBodyData(String token) {
        assertThat(status(token, HttpMethod.PUT, "/api/privacy/consents/BODY_DATA", new ConsentUpdateRequest(true)))
                .isEqualTo(HttpStatus.OK);
    }

    private void recordWeight(String token, String weightKg) {
        assertThat(status(
                        token,
                        HttpMethod.POST,
                        "/api/users/me/body-measurements",
                        new BodyMeasurementRequest(new BigDecimal(weightKg), null, null, null, null)))
                .isEqualTo(HttpStatus.CREATED);
    }

    private HttpStatus status(String token, HttpMethod method, String path, Object body) {
        HttpEntity<?> entity = body == null ? authorized(token) : authorized(token, body);
        return HttpStatus.valueOf(restTemplate.exchange(url(path), method, entity, String.class).getStatusCode().value());
    }

    private String registerAndGetToken(String email, String displayName) {
        AuthResponse response = restTemplate
                .postForEntity(
                        url("/api/auth/register"),
                        new RegisterRequest(email, "password123", "Test", "User", displayName, null, null, null, null, null, null, null),
                        AuthResponse.class)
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
