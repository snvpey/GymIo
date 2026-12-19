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

/** Kudos, comments and reports on a shared session (GYM-168). */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SessionInteractionControllerTest {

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
    void kudos_areOnePerPerson_andShowInTheFeed() throws Exception {
        String owner = registerAndGetToken("ali@example.com", "Ali");
        String follower = registerAndGetToken("bea@example.com", "Bea");
        UUID sessionId = sharedSessionFollowedBy(owner, "Ali", follower);

        assertThat(json(call(follower, HttpMethod.POST, kudos(sessionId), null)).get("kudosCount").asLong()).isEqualTo(1);
        assertThat(json(call(follower, HttpMethod.POST, kudos(sessionId), null)).get("kudosCount").asLong()).isEqualTo(1);

        JsonNode item = json(call(follower, HttpMethod.GET, "/api/social/feed", null)).get("content").get(0);
        assertThat(item.get("kudosCount").asLong()).isEqualTo(1);
        assertThat(item.get("viewerGaveKudos").asBoolean()).isTrue();
        assertThat(item.get("mine").asBoolean()).isFalse();

        // The owner sees their own shared session in the feed too.
        JsonNode ownItem = json(call(owner, HttpMethod.GET, "/api/social/feed", null)).get("content").get(0);
        assertThat(ownItem.get("mine").asBoolean()).isTrue();

        JsonNode removed = json(call(follower, HttpMethod.DELETE, kudos(sessionId), null));
        assertThat(removed.get("kudosCount").asLong()).isZero();
        assertThat(removed.get("viewerGaveKudos").asBoolean()).isFalse();
    }

    @Test
    void comments_canBeDeletedByTheirAuthorOrTheSessionOwnerOnly() throws Exception {
        String owner = registerAndGetToken("carl@example.com", "Carl");
        String follower = registerAndGetToken("dina@example.com", "Dina");
        String otherFollower = registerAndGetToken("eric@example.com", "Eric");
        UUID sessionId = sharedSessionFollowedBy(owner, "Carl", follower);
        follow(otherFollower, "Carl");

        ResponseEntity<String> created = call(follower, HttpMethod.POST, comments(sessionId), Map.of("body", "  Belle séance  "));
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode comment = json(created);
        assertThat(comment.get("body").asText()).isEqualTo("Belle séance");
        assertThat(comment.get("mine").asBoolean()).isTrue();
        String commentId = comment.get("id").asText();

        JsonNode seenByOwner = json(call(owner, HttpMethod.GET, comments(sessionId), null)).get(0);
        assertThat(seenByOwner.get("authorUsername").asText()).isEqualTo("Dina");
        assertThat(seenByOwner.get("canDelete").asBoolean()).isTrue();
        assertThat(seenByOwner.get("mine").asBoolean()).isFalse();

        assertThat(call(otherFollower, HttpMethod.DELETE, comments(sessionId) + "/" + commentId, null).getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(call(owner, HttpMethod.DELETE, comments(sessionId) + "/" + commentId, null).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(json(call(follower, HttpMethod.GET, comments(sessionId), null))).isEmpty();

        String ownCommentId = json(call(otherFollower, HttpMethod.POST, comments(sessionId), Map.of("body", "Bravo"))).get("id").asText();
        assertThat(call(otherFollower, HttpMethod.DELETE, comments(sessionId) + "/" + ownCommentId, null).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(call(follower, HttpMethod.POST, comments(sessionId), Map.of("body", "   ")).getStatusCode().value())
                .isIn(400, 422);
    }

    @Test
    void reportedComment_disappearsForTheReporter_andOwnCommentCannotBeReported() throws Exception {
        String owner = registerAndGetToken("fred@example.com", "Fred");
        String follower = registerAndGetToken("gina@example.com", "Gina");
        UUID sessionId = sharedSessionFollowedBy(owner, "Fred", follower);
        String commentId = json(call(follower, HttpMethod.POST, comments(sessionId), Map.of("body", "Spam"))).get("id").asText();

        assertThat(call(follower, HttpMethod.POST, comments(sessionId) + "/" + commentId + "/report", Map.of()).getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(call(owner, HttpMethod.POST, comments(sessionId) + "/" + commentId + "/report", Map.of("reason", "spam"))
                        .getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(json(call(owner, HttpMethod.GET, comments(sessionId), null))).isEmpty();
        assertThat(json(call(follower, HttpMethod.GET, comments(sessionId), null))).hasSize(1);
        assertThat(jdbcTemplate.queryForObject("select count(*) from comment_reports", Integer.class)).isEqualTo(1);
    }

    @Test
    void strangersAndBlockedAccounts_cannotReachTheSession() throws Exception {
        String owner = registerAndGetToken("hana@example.com", "Hana");
        String follower = registerAndGetToken("ivan@example.com", "Ivan");
        String stranger = registerAndGetToken("jade@example.com", "Jade");
        UUID sessionId = sharedSessionFollowedBy(owner, "Hana", follower);

        assertThat(call(stranger, HttpMethod.GET, comments(sessionId), null).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(call(stranger, HttpMethod.POST, kudos(sessionId), null).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        call(owner, HttpMethod.POST, "/api/social/blocks?username=Ivan", null);
        assertThat(call(follower, HttpMethod.GET, comments(sessionId), null).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    private UUID sharedSessionFollowedBy(String ownerToken, String ownerName, String followerToken) {
        call(ownerToken, HttpMethod.PUT, "/api/users/me/public-profile", new PublicProfileSettingsRequest(true, false, false, false, true));
        follow(followerToken, ownerName);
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
        assertThat(call(ownerToken, HttpMethod.PUT, "/api/workout-sessions/" + session.id() + "/complete", Map.of())
                        .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        return session.id();
    }

    private void follow(String token, String username) {
        assertThat(call(token, HttpMethod.POST, "/api/social/follows?username=" + username, null).getStatusCode())
                .isEqualTo(HttpStatus.OK);
    }

    private static String kudos(UUID sessionId) {
        return "/api/social/sessions/" + sessionId + "/kudos";
    }

    private static String comments(UUID sessionId) {
        return "/api/social/sessions/" + sessionId + "/comments";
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
