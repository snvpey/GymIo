package com.gymio.social;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.social.dto.PublicProfileSettingsRequest;
import com.gymio.support.LegacyExerciseFixtures;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
import java.math.BigDecimal;
import java.util.ArrayList;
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

/** In-app notifications (GYM-200): follows, requests, kudos, comments, unread count. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ActivityNotificationControllerTest {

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
    private ObjectMapper objectMapper;

    @Test
    void followsKudosAndComments_arrive_unread_untilTheListIsOpened() throws Exception {
        String owner = registerAndGetToken("notif-a@example.com", "NotifOwnerA");
        String fan = registerAndGetToken("notif-b@example.com", "NotifFanB");
        updateSettings(owner, new PublicProfileSettingsRequest(true, false, false, false, true));
        post(fan, "/api/social/follows?username=NotifOwnerA", Map.of());
        UUID sessionId = completeBenchSession(owner);
        post(fan, "/api/social/sessions/" + sessionId + "/kudos", Map.of());
        post(fan, "/api/social/sessions/" + sessionId + "/comments", Map.of("body", "Belle séance !"));

        JsonNode list = notifications(owner);
        assertThat(types(list)).containsExactly("COMMENT", "KUDOS", "FOLLOWED");
        assertThat(list.get("unreadCount").asLong()).isEqualTo(3);
        JsonNode comment = list.get("items").get(0);
        assertThat(comment.get("actorUsername").asText()).isEqualTo("NotifFanB");
        assertThat(comment.get("sessionId").asText()).isEqualTo(sessionId.toString());
        assertThat(comment.get("excerpt").asText()).isEqualTo("Belle séance !");
        assertThat(unreadCount(owner)).isEqualTo(3);
        // The fan's own kudos and comment are not notifications for the fan.
        assertThat(notifications(fan).get("items")).isEmpty();

        assertThat(post(owner, "/api/notifications/seen", Map.of()).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(unreadCount(owner)).isZero();
        assertThat(notifications(owner).get("items")).hasSize(3);
    }

    @Test
    void pendingRequests_areListed_andBlockedAccountsDisappear() throws Exception {
        String owner = registerAndGetToken("notif-c@example.com", "NotifOwnerC");
        String requester = registerAndGetToken("notif-d@example.com", "NotifRequesterD");
        // GYM-231: public by default, a request needs a private account.
        updateSettings(owner, new PublicProfileSettingsRequest(false, false, false, false, false));
        post(requester, "/api/social/follows?username=NotifOwnerC", Map.of());

        assertThat(types(notifications(owner))).containsExactly("FOLLOW_REQUEST");

        post(owner, "/api/social/blocks?username=NotifRequesterD", Map.of());
        assertThat(notifications(owner).get("items")).isEmpty();
    }

    @Test
    void notificationsRequireASignedInUser() {
        ResponseEntity<String> response = restTemplate.getForEntity(url("/api/notifications"), String.class);
        assertThat(response.getStatusCode().value()).isIn(401, 403);
    }

    private List<String> types(JsonNode list) {
        List<String> types = new ArrayList<>();
        list.get("items").forEach(item -> types.add(item.get("type").asText()));
        return types;
    }

    private JsonNode notifications(String token) throws Exception {
        ResponseEntity<String> response =
                restTemplate.exchange(url("/api/notifications"), HttpMethod.GET, authorized(token, null), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return objectMapper.readTree(response.getBody());
    }

    private long unreadCount(String token) throws Exception {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/notifications/unread-count"), HttpMethod.GET, authorized(token, null), String.class);
        return objectMapper.readTree(response.getBody()).get("unreadCount").asLong();
    }

    private ResponseEntity<String> post(String token, String path, Object body) {
        return restTemplate.exchange(url(path), HttpMethod.POST, authorized(token, body), String.class);
    }

    private UUID completeBenchSession(String token) {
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
                authorized(token, new CreateSetRequest(5, null, new BigDecimal("60"), null)),
                Object.class);
        ResponseEntity<String> completed = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/complete"),
                HttpMethod.PUT,
                authorized(token, Map.of()),
                String.class);
        assertThat(completed.getStatusCode()).isEqualTo(HttpStatus.OK);
        return session.id();
    }

    private void updateSettings(String token, PublicProfileSettingsRequest request) {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/users/me/public-profile"), HttpMethod.PUT, authorized(token, request), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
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
