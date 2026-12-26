package com.gymio.privacy;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.common.enums.MeasurementProfile;
import com.gymio.common.enums.MuscleRole;
import com.gymio.exercise.dto.CreateExerciseRequest;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.exercise.dto.MuscleTargetRequest;
import com.gymio.media.dto.MediaUploadResponse;
import com.gymio.session.dto.CreateSetRequest;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.support.LegacyExerciseFixtures;
import com.gymio.user.dto.UpdateAvatarRequest;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import com.gymio.workout.dto.WorkoutExerciseRequest;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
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

/** KAN-109: the export holds session details, custom exercises and media, and nothing of another user. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class DataExportControllerTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) throws Exception {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        Path storage = Files.createTempDirectory("gymio-export-test");
        registry.add("gymio.media.storage-path", storage::toString);
    }

    private static final byte[] PNG_BYTES = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    @SuppressWarnings("unchecked")
    void export_containsFollowsAndBlocks() {
        String alice = registerAndGetToken("export-social-a@example.com", "ExportSocialA");
        String bob = registerAndGetToken("export-social-b@example.com", "ExportSocialB");
        restTemplate.exchange(
                url("/api/users/me/public-profile"),
                HttpMethod.PUT,
                authorized(alice, Map.of(
                        "publicProfile", true,
                        "showSessions", true,
                        "showRecords", false,
                        "showMuscles", false,
                        "shareSessionsByDefault", false)),
                String.class);
        restTemplate.exchange(
                url("/api/social/follows?username=ExportSocialA"), HttpMethod.POST, authorized(bob, Map.of()), String.class);

        Map<String, Object> followed = (Map<String, Object>) export(alice).get("social");
        assertThat((List<Map<String, Object>>) followed.get("followers"))
                .extracting(relation -> relation.get("username"))
                .containsExactly("ExportSocialB");
        assertThat((List<Map<String, Object>>) ((Map<String, Object>) export(bob).get("social")).get("following"))
                .extracting(relation -> relation.get("username"))
                .containsExactly("ExportSocialA");

        restTemplate.exchange(
                url("/api/social/blocks?username=ExportSocialA"), HttpMethod.POST, authorized(bob, Map.of()), String.class);

        Map<String, Object> aliceSocial = (Map<String, Object>) export(alice).get("social");
        assertThat((Map<String, Object>) aliceSocial.get("settings")).containsEntry("publicProfile", true);
        // Bob blocked Alice afterwards: the follow is gone both ways, the block is in Bob's export.
        assertThat((List<Object>) aliceSocial.get("followers")).isEmpty();
        Map<String, Object> bobSocial = (Map<String, Object>) export(bob).get("social");
        assertThat((List<Map<String, Object>>) bobSocial.get("blocked"))
                .extracting(relation -> relation.get("username"))
                .containsExactly("ExportSocialA");
    }

    @Test
    @SuppressWarnings("unchecked")
    void export_containsSessionSetsCustomExerciseAndMedia() {
        String token = registerAndGetToken("export-a@example.com", "ExportA");
        String avatar = upload(token);
        restTemplate.exchange(
                url("/api/users/me/avatar"), HttpMethod.PUT, authorized(token, new UpdateAvatarRequest(avatar)), String.class);
        ExerciseDetailResponse custom = createCustomExercise(token, "Mon exercice export", upload(token));
        completeSessionWithThreeSets(token);

        Map<String, Object> export = export(token);

        assertThat(export.get("formatVersion")).isEqualTo(13);
        // GYM-212: the goals are always there, null when not set.
        assertThat((Map<String, Object>) export.get("goals")).containsEntry("sessionsPerWeek", null);
        // GYM-178: the social part is always there. GYM-231: public by default for a new account.
        Map<String, Object> social = (Map<String, Object>) export.get("social");
        assertThat((Map<String, Object>) social.get("settings"))
                .containsEntry("publicProfile", true)
                .containsEntry("defaultPostVisibility", "PUBLIC");
        assertThat((List<Object>) social.get("followers")).isEmpty();
        // GYM-210: the profile reports are always there, empty by default.
        assertThat((List<Object>) social.get("profileReports")).isEmpty();
        // GYM-202: posts and post reports are always there, empty by default.
        assertThat((List<Object>) social.get("posts")).isEmpty();
        assertThat((List<Object>) social.get("postReports")).isEmpty();
        // GYM-222: the reposts are always there, empty by default.
        assertThat((List<Object>) social.get("reposts")).isEmpty();
        List<Map<String, Object>> sessionDetails = (List<Map<String, Object>>) export.get("sessionDetails");
        assertThat(sessionDetails).hasSize(1);
        List<Map<String, Object>> exercises = (List<Map<String, Object>>) sessionDetails.get(0).get("exercises");
        assertThat((List<Object>) exercises.get(0).get("sets")).hasSize(3);

        List<Map<String, Object>> customExercises = (List<Map<String, Object>>) export.get("customExercises");
        assertThat(customExercises).extracting(e -> e.get("id")).containsExactly(custom.id().toString());

        List<Map<String, Object>> media = (List<Map<String, Object>>) export.get("media");
        assertThat(media).extracting(m -> m.get("usage")).containsExactlyInAnyOrder("AVATAR", "EXERCISE_PHOTO");
        for (Map<String, Object> item : media) {
            assertThat((String) item.get("url")).contains("?exp=").contains("&sig=");
            assertThat(item.get("sizeBytes")).isEqualTo(PNG_BYTES.length);
            // The signed URL handed out in the export really serves the file.
            assertThat(restTemplate.getForEntity(url((String) item.get("url")), byte[].class).getStatusCode())
                    .isEqualTo(HttpStatus.OK);
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void export_neverContainsAnotherUsersData() {
        String tokenA = registerAndGetToken("export-iso-a@example.com", "ExportIsoA");
        String tokenB = registerAndGetToken("export-iso-b@example.com", "ExportIsoB");
        createCustomExercise(tokenA, "Exercice de A", upload(tokenA));
        completeSessionWithThreeSets(tokenA);

        Map<String, Object> exportB = export(tokenB);

        assertThat((List<Object>) exportB.get("sessionDetails")).isEmpty();
        assertThat((List<Object>) exportB.get("sessions")).isEmpty();
        assertThat((List<Object>) exportB.get("customExercises")).isEmpty();
        assertThat((List<Object>) exportB.get("media")).isEmpty();
        assertThat(((Map<String, Object>) exportB.get("profile")).get("email")).isEqualTo("export-iso-b@example.com");
    }

    private Map<String, Object> export(String token) {
        ResponseEntity<Map> response =
                restTemplate.exchange(url("/api/privacy/export"), HttpMethod.GET, authorized(token), Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private void completeSessionWithThreeSets(String token) {
        UUID pullUpId = UUID.fromString(LegacyExerciseFixtures.idOf(jdbcTemplate, "PULL_UP"));
        var workoutRequest = new CreateOrUpdateWorkoutRequest(
                "Export day", null, null, List.of(new WorkoutExerciseRequest(pullUpId, null, null, null, null, null)));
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
        UUID sessionExerciseId = session.exercises().get(0).sessionExerciseId();
        for (int reps : new int[] {10, 8, 6}) {
            ResponseEntity<String> created = restTemplate.exchange(
                    url("/api/workout-sessions/" + session.id() + "/session-exercises/" + sessionExerciseId + "/sets"),
                    HttpMethod.POST,
                    authorized(token, new CreateSetRequest(reps, null, null, null)),
                    String.class);
            assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        }
    }

    private ExerciseDetailResponse createCustomExercise(String token, String name, String photoUrl) {
        CreateExerciseRequest request = new CreateExerciseRequest(
                name,
                null,
                "PUSH",
                null,
                Set.of(MeasurementProfile.WEIGHTED_REPS),
                List.of(new MuscleTargetRequest("CHEST", MuscleRole.PRIMARY)),
                photoUrl,
                null);
        ResponseEntity<ExerciseDetailResponse> response = restTemplate.exchange(
                url("/api/exercises"), HttpMethod.POST, authorized(token, request), ExerciseDetailResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody();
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
