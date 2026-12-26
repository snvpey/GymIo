package com.gymio.social;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.social.dto.ProfileSummaryResponse;
import com.gymio.social.dto.PublicProfileResponse;
import com.gymio.social.dto.PublicProfileSettingsRequest;
import com.gymio.social.dto.PublicProfileSettingsResponse;
import com.gymio.social.dto.PublicRecordResponse;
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
import org.springframework.core.ParameterizedTypeReference;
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

/** Access rules of the public profile (GYM-165): private by default, only what the owner ticked. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PublicProfileControllerTest {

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
    void settings_arePublicWithSharingByDefault_forANewAccount() {
        // GYM-231 (decision of 26/12/2026): a new account is public with every sharing choice on.
        String token = registerAndGetToken("nina@example.com", "Nina");

        ResponseEntity<PublicProfileSettingsResponse> settings = restTemplate.exchange(
                url("/api/users/me/public-profile"), HttpMethod.GET, authorized(token), PublicProfileSettingsResponse.class);

        assertThat(settings.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(settings.getBody())
                .isEqualTo(new PublicProfileSettingsResponse(true, true, true, true, true, PostVisibility.PUBLIC));
    }

    @Test
    void settings_ofAnAccountCreatedBefore_areUnchanged() {
        // GYM-231: migration 063 only changes the column defaults. An account created before keeps
        // what it had (private, nothing shared, posts for followers): simulated by writing those values.
        String token = registerAndGetToken("ancien@example.com", "Ancien");
        jdbcTemplate.update("UPDATE users SET public_profile = false, public_show_sessions = false,"
                + " public_show_records = false, public_show_muscles = false, share_sessions_by_default = false,"
                + " default_post_visibility = 'FOLLOWERS' WHERE display_name = 'Ancien'");

        ResponseEntity<PublicProfileSettingsResponse> settings = restTemplate.exchange(
                url("/api/users/me/public-profile"), HttpMethod.GET, authorized(token), PublicProfileSettingsResponse.class);
        assertThat(settings.getBody())
                .isEqualTo(new PublicProfileSettingsResponse(false, false, false, false, false, PostVisibility.FOLLOWERS));

        // A post sent without visibility follows that default.
        ResponseEntity<Map<String, Object>> post = restTemplate.exchange(
                url("/api/posts"),
                HttpMethod.POST,
                authorized(token, Map.of("type", "NOTE", "body", "Ancien compte")),
                new ParameterizedTypeReference<>() {});
        assertThat(post.getBody()).containsEntry("visibility", "FOLLOWERS");
    }

    @Test
    void newAccount_hasNoConsentGranted_andShowsNoHealthDataToOthers() {
        String ownerToken = registerAndGetToken("rgpd-o@example.com", "RgpdOwner");
        String viewerToken = registerAndGetToken("rgpd-v@example.com", "RgpdViewer");
        assertThat(jdbcTemplate.queryForObject(
                        "select count(*) from consents c join users u on u.id = c.user_id"
                                + " where u.display_name = 'RgpdOwner' and c.granted",
                        Long.class))
                .isZero();

        ResponseEntity<Map<String, Object>> profile = getProfileAsMap(viewerToken, "RgpdOwner");
        assertThat(profile.getBody()).containsEntry("contentVisible", true);
        assertThat(profile.getBody().keySet())
                .noneMatch(key -> key.toLowerCase().matches(".*(weight|height|bmi|imc|measurement|calorie).*"));

        // A new post sent without visibility is public.
        ResponseEntity<Map<String, Object>> post = restTemplate.exchange(
                url("/api/posts"),
                HttpMethod.POST,
                authorized(ownerToken, Map.of("type", "NOTE", "body", "Premier post")),
                new ParameterizedTypeReference<>() {});
        assertThat(post.getBody()).containsEntry("visibility", "PUBLIC");
    }

    @Test
    void privateProfile_exposesOnlyUsernameAndAvatar_evenWithItemsTicked() {
        String ownerToken = registerAndGetToken("oscar@example.com", "Oscar");
        String viewerToken = registerAndGetToken("paula@example.com", "Paula");
        recordCompletedBenchSession(ownerToken);
        // Items ticked but the profile itself stays private: still nothing beyond name and avatar.
        updateSettings(ownerToken, new PublicProfileSettingsRequest(false, true, true, true, false));

        ResponseEntity<Map<String, Object>> profile = getProfileAsMap(viewerToken, "Oscar");

        assertThat(profile.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(profile.getBody()).containsEntry("username", "Oscar").containsEntry("publicProfile", false);
        assertThat(profile.getBody().get("completedSessions")).isNull();
        assertThat(profile.getBody().get("records")).isNull();
        assertThat(profile.getBody().get("musclesLast30Days")).isNull();
        assertThat(profile.getBody()).doesNotContainKeys("email", "latestWeightKg", "latestHeightCm", "birthDate");
    }

    @Test
    void bio_isShownWithTheContent_andHiddenOnALockedProfile() {
        String ownerToken = registerAndGetToken("bianca@example.com", "Bianca");
        String viewerToken = registerAndGetToken("carlo@example.com", "Carlo");
        restTemplate.exchange(
                url("/api/users/me/bio"), HttpMethod.PUT, authorized(ownerToken, Map.of("bio", "Jambes le lundi.")), String.class);

        updateSettings(ownerToken, new PublicProfileSettingsRequest(false, true, true, true, false));
        assertThat(getProfileAsMap(viewerToken, "Bianca").getBody().get("bio")).isNull();

        updateSettings(ownerToken, new PublicProfileSettingsRequest(true, true, true, true, false));
        assertThat(getProfileAsMap(viewerToken, "Bianca").getBody()).containsEntry("bio", "Jambes le lundi.");
    }

    @Test
    void publicProfile_showsOnlyTheTickedItems() {
        String ownerToken = registerAndGetToken("quentin@example.com", "Quentin");
        String viewerToken = registerAndGetToken("rose@example.com", "Rose");
        recordCompletedBenchSession(ownerToken);
        updateSettings(ownerToken, new PublicProfileSettingsRequest(true, true, true, false, false));

        ResponseEntity<PublicProfileResponse> profile = restTemplate.exchange(
                url("/api/profiles/by-username?username=quentin"),
                HttpMethod.GET,
                authorized(viewerToken),
                PublicProfileResponse.class);

        assertThat(profile.getStatusCode()).isEqualTo(HttpStatus.OK);
        PublicProfileResponse body = profile.getBody();
        assertThat(body.username()).isEqualTo("Quentin");
        assertThat(body.publicProfile()).isTrue();
        assertThat(body.completedSessions()).isEqualTo(1L);
        assertThat(body.records()).extracting(PublicRecordResponse::exerciseCode).containsExactly("BENCH_PRESS");
        assertThat(body.musclesLast30Days()).isNull();
    }

    @Test
    void search_findsByPrefix_andIgnoresTooShortQueries() {
        String token = registerAndGetToken("samuel@example.com", "Samuel");
        registerAndGetToken("sarah@example.com", "Sarah");

        ResponseEntity<List<ProfileSummaryResponse>> found = restTemplate.exchange(
                url("/api/profiles/search?q=sam"),
                HttpMethod.GET,
                authorized(token),
                new ParameterizedTypeReference<>() {});
        assertThat(found.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(found.getBody()).extracting(ProfileSummaryResponse::username).containsExactly("Samuel");

        ResponseEntity<List<ProfileSummaryResponse>> tooShort = restTemplate.exchange(
                url("/api/profiles/search?q=s"),
                HttpMethod.GET,
                authorized(token),
                new ParameterizedTypeReference<>() {});
        assertThat(tooShort.getBody()).isEmpty();
    }

    @Test
    void unknownUsername_isNotFound() {
        String token = registerAndGetToken("theo@example.com", "Theo");

        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/profiles/by-username?username=nobody-here"), HttpMethod.GET, authorized(token), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void profilesAndSearch_requireASignedInUser() {
        registerAndGetToken("ugo@example.com", "Ugo");

        ResponseEntity<String> profile =
                restTemplate.getForEntity(url("/api/profiles/by-username?username=Ugo"), String.class);
        ResponseEntity<String> search = restTemplate.getForEntity(url("/api/profiles/search?q=ugo"), String.class);

        assertThat(profile.getStatusCode().value()).isIn(401, 403);
        assertThat(search.getStatusCode().value()).isIn(401, 403);
    }

    @Test
    void updateSettings_withAMissingChoice_isRejected() {
        String token = registerAndGetToken("victor@example.com", "Victor");

        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/users/me/public-profile"),
                HttpMethod.PUT,
                authorized(token, Map.of("publicProfile", true)),
                String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    @SuppressWarnings("unchecked")
    void friendProfile_addsCountsEvolutionAndBadges_withoutWeight() {
        String ownerToken = registerAndGetToken("wanda@example.com", "Wanda");
        String viewerToken = registerAndGetToken("xavier@example.com", "Xavier");
        recordCompletedBenchSession(ownerToken);
        updateSettings(ownerToken, new PublicProfileSettingsRequest(true, true, false, false, false));
        follow(viewerToken, "Wanda");

        Map<String, Object> body = getProfileAsMap(viewerToken, "Wanda").getBody();

        assertThat(((Number) body.get("followers")).longValue()).isEqualTo(1L);
        assertThat(((Number) body.get("following")).longValue()).isEqualTo(0L);
        List<Map<String, Object>> evolution = (List<Map<String, Object>>) body.get("evolution");
        assertThat(evolution).hasSize(12);
        Map<String, Object> currentWeek = evolution.get(11);
        assertThat(((Number) currentWeek.get("sessions")).intValue()).isEqualTo(1);
        assertThat(currentWeek).containsKey("durationSeconds").doesNotContainKeys("volumeKg");
        // First completed session: the first WORKOUT_COUNT badge is unlocked, never a body tracking one.
        List<Map<String, Object>> badges = (List<Map<String, Object>>) body.get("badges");
        assertThat(badges).isNotEmpty();
        assertThat(badges).extracting(badge -> badge.get("category")).doesNotContain("BODY_TRACKING");
        assertThat(body).doesNotContainKeys("latestWeightKg", "latestHeightCm", "birthDate");
    }

    @Test
    void friendProfile_hidesEvolutionAndBadges_whenSessionsAreNotShown() {
        String ownerToken = registerAndGetToken("yann@example.com", "Yann");
        String viewerToken = registerAndGetToken("zoe@example.com", "Zoe");
        recordCompletedBenchSession(ownerToken);
        updateSettings(ownerToken, new PublicProfileSettingsRequest(true, false, true, false, false));

        Map<String, Object> body = getProfileAsMap(viewerToken, "Yann").getBody();

        assertThat(body.get("evolution")).isNull();
        assertThat(body.get("badges")).isNull();
        assertThat(body.get("followers")).isNotNull();
    }

    @Test
    void lockedProfile_hasNoCountsNoEvolutionNoBadges() {
        String ownerToken = registerAndGetToken("adele@example.com", "Adele");
        String viewerToken = registerAndGetToken("bruno@example.com", "Bruno");
        recordCompletedBenchSession(ownerToken);
        updateSettings(ownerToken, new PublicProfileSettingsRequest(false, true, true, true, false));

        Map<String, Object> body = getProfileAsMap(viewerToken, "Adele").getBody();

        assertThat(body).containsEntry("contentVisible", false);
        assertThat(body.get("followers")).isNull();
        assertThat(body.get("following")).isNull();
        assertThat(body.get("evolution")).isNull();
        assertThat(body.get("badges")).isNull();
    }

    @Test
    @SuppressWarnings("unchecked")
    void activities_areForTheOwnerAndAcceptedFollowersOnly() {
        String ownerToken = registerAndGetToken("celia@example.com", "Celia");
        String followerToken = registerAndGetToken("david@example.com", "David");
        String strangerToken = registerAndGetToken("emma@example.com", "Emma");
        // Public profile, sessions shared by default.
        updateSettings(ownerToken, new PublicProfileSettingsRequest(true, true, false, false, true));
        follow(followerToken, "Celia");
        recordCompletedBenchSession(ownerToken);

        assertThat((List<Object>) activities(followerToken, "Celia").get("content")).hasSize(1);
        assertThat((List<Object>) activities(ownerToken, "Celia").get("content")).hasSize(1);
        // Public profile but not followed: sharing targets the followers, so nothing.
        assertThat((List<Object>) activities(strangerToken, "Celia").get("content")).isEmpty();

        restTemplate.exchange(
                url("/api/social/blocks?username=Celia"), HttpMethod.POST, authorized(followerToken), String.class);
        ResponseEntity<String> blocked = restTemplate.exchange(
                url("/api/profiles/activities?username=Celia"), HttpMethod.GET, authorized(followerToken), String.class);
        assertThat(blocked.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void reportProfile_isStoredOnce_andRefusedOnOneself() {
        String ownerToken = registerAndGetToken("fabien@example.com", "Fabien");
        String reporterToken = registerAndGetToken("gaelle@example.com", "Gaelle");

        ResponseEntity<String> first = report(reporterToken, "Fabien", Map.of("reason", "Spam"));
        ResponseEntity<String> second = report(reporterToken, "Fabien", Map.of());
        ResponseEntity<String> own = report(ownerToken, "Fabien", Map.of());

        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(own.getStatusCode().is4xxClientError()).isTrue();
        Integer count = jdbcTemplate.queryForObject(
                "select count(*) from profile_reports r join users u on u.id = r.reported_id where u.display_name = 'Fabien'",
                Integer.class);
        assertThat(count).isEqualTo(1);
    }

    private void follow(String token, String username) {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/social/follows?username=" + username), HttpMethod.POST, authorized(token, Map.of()), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private Map<String, Object> activities(String token, String username) {
        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url("/api/profiles/activities?username=" + username),
                HttpMethod.GET,
                authorized(token),
                new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private ResponseEntity<String> report(String token, String username, Map<String, Object> body) {
        return restTemplate.exchange(
                url("/api/profiles/report?username=" + username), HttpMethod.POST, authorized(token, body), String.class);
    }

    private void recordCompletedBenchSession(String token) {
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
                authorized(token, new CreateSetRequest(5, null, new BigDecimal("80"), null)),
                Object.class);
        ResponseEntity<String> completed = restTemplate.exchange(
                url("/api/workout-sessions/" + session.id() + "/complete"),
                HttpMethod.PUT,
                authorized(token, Map.of()),
                String.class);
        assertThat(completed.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private void updateSettings(String token, PublicProfileSettingsRequest request) {
        ResponseEntity<PublicProfileSettingsResponse> response = restTemplate.exchange(
                url("/api/users/me/public-profile"),
                HttpMethod.PUT,
                authorized(token, request),
                PublicProfileSettingsResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private ResponseEntity<Map<String, Object>> getProfileAsMap(String token, String username) {
        return restTemplate.exchange(
                url("/api/profiles/by-username?username=" + username),
                HttpMethod.GET,
                authorized(token),
                new ParameterizedTypeReference<>() {});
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
