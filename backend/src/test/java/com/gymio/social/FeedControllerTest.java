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

/** Activity feed (GYM-167): shared completed sessions of accepted follows only. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class FeedControllerTest {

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
    void sharedSessions_ofFollowedAccounts_areInTheFeed_withoutHealthData() throws Exception {
        String owner = registerAndGetToken("noah@example.com", "Noah");
        String follower = registerAndGetToken("olga@example.com", "Olga");
        String stranger = registerAndGetToken("pierre@example.com", "Pierre");
        updateSettings(owner, new PublicProfileSettingsRequest(true, false, false, false, true));
        follow(follower, "Noah");

        completeBenchSession(owner, "80");
        completeBenchSession(owner, "90");

        JsonNode feed = feed(follower, 0, 20);
        assertThat(feed.get("totalElements").asInt()).isEqualTo(2);
        JsonNode latest = feed.get("content").get(0);
        assertThat(latest.get("username").asText()).isEqualTo("Noah");
        assertThat(latest.get("workoutName").asText()).isEqualTo("Push day");
        assertThat(latest.get("setsCount").asInt()).isEqualTo(1);
        assertThat(new BigDecimal(latest.get("externalVolumeKg").asText())).isEqualByComparingTo("450");
        assertThat(latest.get("durationSeconds").isNull()).isFalse();
        assertThat(latest.get("recordsBroken")).hasSize(1);
        // GYM-190: the code of each record, in the same order, so the app can translate the name.
        assertThat(latest.get("recordsBrokenCodes")).hasSize(1);
        assertThat(latest.get("recordsBrokenCodes").get(0).asText()).isEqualTo("BENCH_PRESS");
        assertThat(latest.get("muscleCodes").size()).isPositive();
        assertThat(latest.has("latestWeightKg")).isFalse();
        assertThat(latest.has("bodyWeightAtSetKg")).isFalse();
        // The first ever session beat nothing: no record broken.
        assertThat(feed.get("content").get(1).get("recordsBroken")).isEmpty();
        assertThat(feed.get("content").get(1).get("recordsBrokenCodes")).isEmpty();

        JsonNode firstPage = feed(follower, 0, 1);
        assertThat(firstPage.get("content")).hasSize(1);
        assertThat(firstPage.get("totalElements").asInt()).isEqualTo(2);

        assertThat(feed(stranger, 0, 20).get("content")).isEmpty();
    }

    @Test
    void sessionsAreNotSharedByDefault_andCanBeSharedAfterwards() throws Exception {
        String owner = registerAndGetToken("quinn@example.com", "Quinn");
        String follower = registerAndGetToken("raph@example.com", "Raph");
        updateSettings(owner, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(follower, "Quinn");

        UUID sessionId = completeBenchSession(owner, "60");
        assertThat(feed(follower, 0, 20).get("content")).isEmpty();

        ResponseEntity<String> shared = restTemplate.exchange(
                url("/api/social/sessions/" + sessionId + "/sharing"),
                HttpMethod.PUT,
                authorized(owner, Map.of("shared", true)),
                String.class);
        assertThat(shared.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(feed(follower, 0, 20).get("content")).hasSize(1);

        ResponseEntity<String> notMine = restTemplate.exchange(
                url("/api/social/sessions/" + sessionId + "/sharing"),
                HttpMethod.PUT,
                authorized(follower, Map.of("shared", false)),
                String.class);
        assertThat(notMine.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void pendingRequest_doesNotGiveAccessToTheFeed() throws Exception {
        String owner = registerAndGetToken("sacha@example.com", "Sacha");
        String requester = registerAndGetToken("tom@example.com", "Tom");
        updateSettings(owner, new PublicProfileSettingsRequest(false, false, false, false, true));
        follow(requester, "Sacha");

        completeBenchSession(owner, "70");

        assertThat(feed(requester, 0, 20).get("content")).isEmpty();
    }

    @Test
    void homeFeed_mixesSessionsNotesAndArticles_ofFollowedAccounts_page_by_page() throws Exception {
        String owner = registerAndGetToken("home-a@example.com", "HomeOwnerA");
        String follower = registerAndGetToken("home-b@example.com", "HomeFollowerB");
        String stranger = registerAndGetToken("home-c@example.com", "HomeStrangerC");
        updateSettings(owner, new PublicProfileSettingsRequest(true, false, false, false, true));
        follow(follower, "HomeOwnerA");

        completeBenchSession(owner, "80");
        String noteId = createPost(owner, Map.of("type", "NOTE", "body", "Jambes faites"));
        completeBenchSession(owner, "90");
        createPost(owner, Map.of("type", "ARTICLE", "title", "Mon programme", "body", "Trois séances."));

        JsonNode all = homeFeed(follower, null, 20);
        JsonNode items = all.get("items");
        assertThat(items).hasSize(4);
        assertThat(all.get("nextBefore").isNull()).isTrue();
        // Most recent first: article, session, note, session.
        assertThat(items.get(0).get("kind").asText()).isEqualTo("POST");
        assertThat(items.get(0).get("post").get("type").asText()).isEqualTo("ARTICLE");
        assertThat(items.get(0).get("post").get("readingMinutes").asInt()).isEqualTo(1);
        assertThat(items.get(1).get("kind").asText()).isEqualTo("SESSION");
        assertThat(items.get(1).get("session").get("username").asText()).isEqualTo("HomeOwnerA");
        assertThat(items.get(1).get("session").has("latestWeightKg")).isFalse();
        assertThat(items.get(2).get("post").get("type").asText()).isEqualTo("NOTE");
        assertThat(items.get(3).get("kind").asText()).isEqualTo("SESSION");

        // Two by two: the cursor gives the rest, without a repeat.
        JsonNode first = homeFeed(follower, null, 2);
        assertThat(first.get("items")).hasSize(2);
        String cursor = first.get("nextBefore").asText();
        JsonNode second = homeFeed(follower, cursor, 2);
        assertThat(second.get("items")).hasSize(2);
        assertThat(second.get("items").get(0).get("post").get("type").asText()).isEqualTo("NOTE");
        assertThat(second.get("nextBefore").isNull()).isTrue();

        // Not followed: nothing. Reported note: gone for the reporter.
        assertThat(homeFeed(stranger, null, 20).get("items")).isEmpty();
        restTemplate.exchange(
                url("/api/posts/" + noteId + "/report"), HttpMethod.POST, authorized(follower, Map.of()), String.class);
        assertThat(homeFeed(follower, null, 20).get("items")).hasSize(3);
    }

    private String createPost(String token, Map<String, Object> request) throws Exception {
        ResponseEntity<String> response =
                restTemplate.exchange(url("/api/posts"), HttpMethod.POST, authorized(token, request), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return objectMapper.readTree(response.getBody()).get("id").asText();
    }

    private JsonNode homeFeed(String token, String before, int size) throws Exception {
        String query = "/api/social/home-feed?size=" + size
                + (before == null ? "" : "&before=" + java.net.URLEncoder.encode(before, java.nio.charset.StandardCharsets.UTF_8));
        ResponseEntity<String> response = restTemplate.exchange(url(query), HttpMethod.GET, authorized(token), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return objectMapper.readTree(response.getBody());
    }

    private UUID completeBenchSession(String token, String loadKg) {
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
                authorized(token, new CreateSetRequest(5, null, new BigDecimal(loadKg), null)),
                Object.class);
        ResponseEntity<String> completed = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/complete"),
                HttpMethod.PUT,
                authorized(token, Map.of()),
                String.class);
        assertThat(completed.getStatusCode()).isEqualTo(HttpStatus.OK);
        return session.id();
    }

    private JsonNode feed(String token, int page, int size) throws Exception {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/social/feed?page=" + page + "&size=" + size), HttpMethod.GET, authorized(token), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return objectMapper.readTree(response.getBody());
    }

    private void follow(String token, String username) {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/social/follows?username=" + username), HttpMethod.POST, authorized(token), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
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
