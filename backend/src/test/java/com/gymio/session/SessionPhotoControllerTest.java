package com.gymio.session;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.media.dto.MediaUploadResponse;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.SessionPhotoRequest;
import com.gymio.session.dto.SessionPhotoResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.support.LegacyExerciseFixtures;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ByteArrayResource;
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
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** GYM-208: optional photo at the end of a session, stored unsigned, signed for its owner. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SessionPhotoControllerTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    private static final byte[] PNG_BYTES = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void photo_setOnCompletedSession_storedUnsigned_signedOnDetail_thenRemoved() {
        String token = registerAndGetToken("photo@example.com", "Photo");
        UUID sessionId = startSession(token);

        ResponseEntity<String> inProgress = restTemplate.exchange(
                url("/api/workout-sessions/" + sessionId + "/photo"),
                HttpMethod.PUT,
                authorized(token, new SessionPhotoRequest(upload(token))),
                String.class);
        assertThat(inProgress.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(inProgress.getBody()).contains("session.not-completed");

        restTemplate.exchange(url("/api/workout-sessions/" + sessionId + "/complete"), HttpMethod.PUT, authorized(token), String.class);

        String uploaded = upload(token);
        ResponseEntity<SessionPhotoResponse> set = restTemplate.exchange(
                url("/api/workout-sessions/" + sessionId + "/photo"),
                HttpMethod.PUT,
                authorized(token, new SessionPhotoRequest(uploaded)),
                SessionPhotoResponse.class);
        assertThat(set.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(set.getBody().photoUrl()).contains("/api/media/files/").contains("sig=");

        String stored = jdbcTemplate.queryForObject("select photo_url from workout_sessions where id = ?", String.class, sessionId);
        assertThat(stored).startsWith("/api/media/files/").doesNotContain("sig=");

        SessionDetailResponse detail = restTemplate
                .exchange(url("/api/workout-sessions/" + sessionId), HttpMethod.GET, authorized(token), SessionDetailResponse.class)
                .getBody();
        assertThat(detail.photoUrl()).contains("sig=");

        ResponseEntity<SessionPhotoResponse> removed = restTemplate.exchange(
                url("/api/workout-sessions/" + sessionId + "/photo"),
                HttpMethod.PUT,
                authorized(token, new SessionPhotoRequest(null)),
                SessionPhotoResponse.class);
        assertThat(removed.getBody().photoUrl()).isNull();
    }

    @Test
    void photo_rejectsExternalUrl_andAnotherUsersSession() {
        String tokenA = registerAndGetToken("owner@example.com", "Owner");
        String tokenB = registerAndGetToken("other@example.com", "Other");
        UUID sessionId = startSession(tokenA);
        restTemplate.exchange(url("/api/workout-sessions/" + sessionId + "/complete"), HttpMethod.PUT, authorized(tokenA), String.class);

        ResponseEntity<String> external = restTemplate.exchange(
                url("/api/workout-sessions/" + sessionId + "/photo"),
                HttpMethod.PUT,
                authorized(tokenA, new SessionPhotoRequest("https://example.com/photo.jpg")),
                String.class);
        assertThat(external.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(external.getBody()).contains("session.photo-invalid");

        ResponseEntity<String> foreign = restTemplate.exchange(
                url("/api/workout-sessions/" + sessionId + "/photo"),
                HttpMethod.PUT,
                authorized(tokenB, new SessionPhotoRequest(upload(tokenB))),
                String.class);
        assertThat(foreign.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    private UUID startSession(String token) {
        String benchPressId = LegacyExerciseFixtures.idOf(jdbcTemplate, "BENCH_PRESS");
        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Push day", null, null, List.of(new WorkoutExerciseRequest(UUID.fromString(benchPressId), null, null, null, null, null)));
        WorkoutDetailResponse workout = restTemplate
                .exchange(url("/api/workouts"), HttpMethod.POST, authorized(token, workoutRequest), WorkoutDetailResponse.class)
                .getBody();
        return restTemplate
                .exchange(
                        url("/api/workout-sessions"),
                        HttpMethod.POST,
                        authorized(token, new StartSessionRequest(workout.id())),
                        SessionDetailResponse.class)
                .getBody()
                .id();
    }

    private String upload(String token) {
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", new ByteArrayResource(PNG_BYTES) {
            @Override
            public String getFilename() {
                return "photo.png";
            }
        });
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        ResponseEntity<MediaUploadResponse> response = restTemplate.exchange(
                url("/api/media/uploads"), HttpMethod.POST, new HttpEntity<>(body, headers), MediaUploadResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody().url();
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
