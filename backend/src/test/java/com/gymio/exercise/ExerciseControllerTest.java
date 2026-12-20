package com.gymio.exercise;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.support.LegacyExerciseFixtures;
import com.gymio.common.enums.MeasurementProfile;
import com.gymio.common.enums.MuscleRole;
import com.gymio.exercise.dto.CreateExerciseRequest;
import com.gymio.exercise.dto.ExerciseCatalogResponse;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.exercise.dto.ExerciseSummaryResponse;
import com.gymio.exercise.dto.MuscleTargetRequest;
import java.util.List;
import java.util.Map;
import java.util.Set;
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
class ExerciseControllerTest {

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
    void catalog_containsSeededExercises() {
        String token = registerAndGetToken("karl@example.com", "Karl");
        LegacyExerciseFixtures.ensure(jdbcTemplate);

        // The catalog holds ~1,000 OpenGym exercises (017): search the hand-seeded one by name.
        ResponseEntity<Map> response = restTemplate.exchange(
                url("/api/exercises?q={q}&size=500"), HttpMethod.GET, authorized(token), Map.class, "Développé couché");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<?> content = (List<?>) response.getBody().get("content");
        assertThat(content).isNotEmpty();
        assertThat(content.toString()).contains("code=BENCH_PRESS");
    }

    @Test
    @SuppressWarnings("unchecked")
    void catalog_filtersByMuscle() {
        String token = registerAndGetToken("lea@example.com", "Lea");
        LegacyExerciseFixtures.ensure(jdbcTemplate);

        ResponseEntity<Map> response = restTemplate.exchange(
                url("/api/exercises?muscle=CALVES&size=50"), HttpMethod.GET, authorized(token), Map.class);

        List<Map<String, Object>> content = (List<Map<String, Object>>) response.getBody().get("content");
        assertThat(content).isNotEmpty();
        assertThat(content).allSatisfy(exercise -> assertThat(
                        ((List<Map<String, Object>>) exercise.get("muscles")).stream().map(m -> m.get("muscleCode")))
                .contains("CALVES"));

        ResponseEntity<Map> calfRaise = restTemplate.exchange(
                url("/api/exercises?muscle=CALVES&q={q}&size=500"), HttpMethod.GET, authorized(token), Map.class,
                "Extension mollets");
        assertThat(calfRaise.getBody().get("content").toString()).contains("code=CALF_RAISE");
    }

    @Test
    void createCustomExercise_thenVisibleOnlyToOwner() {
        String tokenA = registerAndGetToken("mia@example.com", "Mia");
        String tokenB = registerAndGetToken("noah@example.com", "Noah");

        CreateExerciseRequest request = new CreateExerciseRequest(
                "Exercice de Mia",
                "Description",
                "PUSH",
                null,
                Set.of(MeasurementProfile.WEIGHTED_REPS),
                List.of(new MuscleTargetRequest("CHEST", MuscleRole.PRIMARY)),
                null,
                null);

        ResponseEntity<ExerciseDetailResponse> created = restTemplate.exchange(
                url("/api/exercises"), HttpMethod.POST, authorized(tokenA, request), ExerciseDetailResponse.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(created.getBody().systemExercise()).isFalse();
        var exerciseId = created.getBody().id();

        ResponseEntity<ExerciseDetailResponse> ownerView = restTemplate.exchange(
                url("/api/exercises/" + exerciseId), HttpMethod.GET, authorized(tokenA), ExerciseDetailResponse.class);
        assertThat(ownerView.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> otherUserView = restTemplate.exchange(
                url("/api/exercises/" + exerciseId), HttpMethod.GET, authorized(tokenB), String.class);
        assertThat(otherUserView.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void publicCatalog_listsOnlySystemExercises_andIsEmptyWhenTheAppIsUpToDate() {
        // GYM-198: no token, the app downloads it in the background.
        ResponseEntity<ExerciseCatalogResponse> first =
                restTemplate.getForEntity(url("/api/exercises/catalog"), ExerciseCatalogResponse.class);
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(first.getBody().version()).hasSize(16);
        assertThat(first.getBody().exercises()).isNotEmpty().allMatch(ExerciseSummaryResponse::systemExercise);

        ResponseEntity<ExerciseCatalogResponse> upToDate = restTemplate.getForEntity(
                url("/api/exercises/catalog?version=" + first.getBody().version()), ExerciseCatalogResponse.class);
        assertThat(upToDate.getBody().version()).isEqualTo(first.getBody().version());
        assertThat(upToDate.getBody().exercises()).isNull();
    }

    @Test
    void mine_listsOnlyTheUsersOwnExercises() {
        String tokenA = registerAndGetToken("olga@example.com", "Olga");
        String tokenB = registerAndGetToken("paul@example.com", "Paul");
        CreateExerciseRequest request = new CreateExerciseRequest(
                "Exercice d'Olga",
                null,
                "PUSH",
                null,
                Set.of(MeasurementProfile.WEIGHTED_REPS),
                List.of(new MuscleTargetRequest("CHEST", MuscleRole.PRIMARY)),
                null,
                null);
        restTemplate.exchange(url("/api/exercises"), HttpMethod.POST, authorized(tokenA, request), ExerciseDetailResponse.class);

        ResponseEntity<ExerciseSummaryResponse[]> mineA = restTemplate.exchange(
                url("/api/exercises/mine"), HttpMethod.GET, authorized(tokenA), ExerciseSummaryResponse[].class);
        ResponseEntity<ExerciseSummaryResponse[]> mineB = restTemplate.exchange(
                url("/api/exercises/mine"), HttpMethod.GET, authorized(tokenB), ExerciseSummaryResponse[].class);

        assertThat(mineA.getBody()).extracting(ExerciseSummaryResponse::name).containsExactly("Exercice d'Olga");
        assertThat(mineB.getBody()).isEmpty();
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
