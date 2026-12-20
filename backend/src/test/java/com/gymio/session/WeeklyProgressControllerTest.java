package com.gymio.session;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.session.dto.WeekProgressResponse;
import com.gymio.session.dto.WeeklyProgressResponse;
import com.gymio.support.LegacyExerciseFixtures;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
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

/** Progrès screen (GYM-211): weeks before the account are empty, never 0 sessions. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class WeeklyProgressControllerTest {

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
    void newAccount_hasTwelveWeeks_onlyTheCurrentOneKnown() {
        String token = registerAndGetToken("progress-a@example.com", "ProgressA");

        WeeklyProgressResponse progress = weeklyProgress(token);

        List<WeekProgressResponse> weeks = progress.weeks();
        assertThat(weeks).hasSize(12);
        LocalDate thisMonday = LocalDate.now(ZoneOffset.UTC).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        assertThat(weeks.get(11).weekStart()).isEqualTo(thisMonday);
        assertThat(weeks.get(0).weekStart()).isEqualTo(thisMonday.minusWeeks(11));
        // Before the account: no data at all.
        assertThat(weeks.get(10).sessions()).isNull();
        assertThat(weeks.get(10).volumeKg()).isNull();
        // The current week is known: 0 sessions is a real 0.
        assertThat(weeks.get(11).sessions()).isZero();
        assertThat(weeks.get(11).durationSeconds()).isZero();
        assertThat(progress.trainingDays()).isEmpty();
    }

    @Test
    void completedSession_countsInTheCurrentWeek_withItsExternalVolume() {
        String token = registerAndGetToken("progress-b@example.com", "ProgressB");
        completeSession(token, new BigDecimal("40"), 10);

        WeeklyProgressResponse progress = weeklyProgress(token);

        WeekProgressResponse current = progress.weeks().get(progress.weeks().size() - 1);
        assertThat(current.sessions()).isEqualTo(1);
        assertThat(current.volumeKg()).isEqualByComparingTo("400");
        assertThat(progress.trainingDays()).containsExactly(LocalDate.now(ZoneOffset.UTC));
    }

    @Test
    void bodyweightOnlySession_hasAnUnknownVolume() {
        String token = registerAndGetToken("progress-c@example.com", "ProgressC");
        completeSession(token, null, 8);

        WeekProgressResponse current = weeklyProgress(token).weeks().get(11);

        assertThat(current.sessions()).isEqualTo(1);
        assertThat(current.volumeKg()).isNull();
    }

    @Test
    void weeks_areBoundedAndNeedASignedInUser() {
        String token = registerAndGetToken("progress-d@example.com", "ProgressD");
        ResponseEntity<WeeklyProgressResponse> many = restTemplate.exchange(
                url("/api/workout-sessions/weekly-progress?weeks=500"), HttpMethod.GET, authorized(token, null), WeeklyProgressResponse.class);
        assertThat(many.getBody().weeks()).hasSize(52);

        assertThat(restTemplate.getForEntity(url("/api/workout-sessions/weekly-progress"), String.class).getStatusCode().value())
                .isIn(401, 403);
    }

    private void completeSession(String token, BigDecimal load, int reps) {
        UUID pullUpId = UUID.fromString(LegacyExerciseFixtures.idOf(jdbcTemplate, "PULL_UP"));
        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Progress day", null, null, List.of(new WorkoutExerciseRequest(pullUpId, null, null, null, null, null)));
        WorkoutDetailResponse workout = restTemplate
                .exchange(url("/api/workouts"), HttpMethod.POST, authorized(token, workoutRequest), WorkoutDetailResponse.class)
                .getBody();
        SessionDetailResponse session = restTemplate
                .exchange(url("/api/workout-sessions"), HttpMethod.POST, authorized(token, new StartSessionRequest(workout.id())), SessionDetailResponse.class)
                .getBody();
        UUID sessionExerciseId = session.exercises().get(0).sessionExerciseId();
        ResponseEntity<String> created = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets"),
                HttpMethod.POST,
                authorized(token, new CreateSetRequest(reps, (Integer) null, load, (String) null)),
                String.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        ResponseEntity<String> completed = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/complete"), HttpMethod.PUT, authorized(token, null), String.class);
        assertThat(completed.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private WeeklyProgressResponse weeklyProgress(String token) {
        ResponseEntity<WeeklyProgressResponse> response = restTemplate.exchange(
                url("/api/workout-sessions/weekly-progress"), HttpMethod.GET, authorized(token, null), WeeklyProgressResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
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
