package com.gymio.program;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.program.dto.CreateProgramRequest;
import com.gymio.program.dto.ProgramDayRequest;
import com.gymio.program.dto.ProgramDetailResponse;
import com.gymio.program.dto.ProgramSummaryResponse;
import com.gymio.support.LegacyExerciseFixtures;
import com.gymio.workout.dto.WorkoutExerciseRequest;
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

/** KAN-75 : sauvegarde d'un programme multi-jours. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ProgramControllerTest {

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
    void create_list_detail_delete_fullFlow() {
        String token = registerAndGetToken("prog-owner@example.com", "ProgOwner");
        UUID benchPress = exerciseId("BENCH_PRESS");
        UUID pullUp = exerciseId("PULL_UP");
        UUID squat = exerciseId("SQUAT");

        CreateProgramRequest request = new CreateProgramRequest(
                "Haut / bas",
                45,
                List.of(
                        new ProgramDayRequest(null, List.of(exercise(benchPress), exercise(pullUp))),
                        new ProgramDayRequest("Jambes", List.of(exercise(squat)))));

        ResponseEntity<ProgramDetailResponse> created = restTemplate.exchange(
                url("/api/programs"), HttpMethod.POST, authorized(token, request), ProgramDetailResponse.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        ProgramDetailResponse program = created.getBody();
        assertThat(program.name()).isEqualTo("Haut / bas");
        assertThat(program.days()).hasSize(2);
        assertThat(program.days().get(0).dayIndex()).isZero();
        assertThat(program.days().get(0).workout().name()).isEqualTo("Haut / bas · Jour 1");
        assertThat(program.days().get(0).workout().exercises()).hasSize(2);
        assertThat(program.days().get(0).workout().estimatedDurationMinutes()).isEqualTo(45);
        assertThat(program.days().get(1).workout().name()).isEqualTo("Jambes");

        // Chaque jour est un workout normal : il apparaît dans la liste des workouts.
        ResponseEntity<Map> workouts =
                restTemplate.exchange(url("/api/workouts"), HttpMethod.GET, authorized(token), Map.class);
        assertThat(workouts.getBody().get("content").toString()).contains("Haut / bas · Jour 1", "Jambes");

        ResponseEntity<List<ProgramSummaryResponse>> list = restTemplate.exchange(
                url("/api/programs"), HttpMethod.GET, authorized(token), new ParameterizedTypeReference<>() {});
        assertThat(list.getBody()).singleElement().satisfies(summary -> {
            assertThat(summary.id()).isEqualTo(program.id());
            assertThat(summary.dayCount()).isEqualTo(2);
        });

        ResponseEntity<Void> deleted = restTemplate.exchange(
                url("/api/programs/" + program.id()), HttpMethod.DELETE, authorized(token), Void.class);
        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        ResponseEntity<String> afterDelete = restTemplate.exchange(
                url("/api/programs/" + program.id()), HttpMethod.GET, authorized(token), String.class);
        assertThat(afterDelete.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // Les workouts du programme restent à l'utilisateur.
        ResponseEntity<String> workoutStillThere = restTemplate.exchange(
                url("/api/workouts/" + program.days().get(1).workout().id()), HttpMethod.GET, authorized(token), String.class);
        assertThat(workoutStillThere.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void deletingADayWorkout_removesOnlyThatDay() {
        String token = registerAndGetToken("prog-day@example.com", "ProgDay");
        CreateProgramRequest request = new CreateProgramRequest(
                "Deux jours",
                null,
                List.of(
                        new ProgramDayRequest(null, List.of(exercise(exerciseId("BENCH_PRESS")))),
                        new ProgramDayRequest(null, List.of(exercise(exerciseId("SQUAT"))))));
        ProgramDetailResponse program = restTemplate
                .exchange(url("/api/programs"), HttpMethod.POST, authorized(token, request), ProgramDetailResponse.class)
                .getBody();

        restTemplate.exchange(
                url("/api/workouts/" + program.days().get(0).workout().id()), HttpMethod.DELETE, authorized(token), Void.class);

        ProgramDetailResponse detail = restTemplate
                .exchange(url("/api/programs/" + program.id()), HttpMethod.GET, authorized(token), ProgramDetailResponse.class)
                .getBody();
        assertThat(detail.days()).singleElement().satisfies(day -> assertThat(day.dayIndex()).isEqualTo(1));
    }

    @Test
    void invalidExercise_rollsBackTheWholeProgram() {
        String token = registerAndGetToken("prog-invalid@example.com", "ProgInvalid");
        CreateProgramRequest request = new CreateProgramRequest(
                "Cassé",
                null,
                List.of(
                        new ProgramDayRequest(null, List.of(exercise(exerciseId("BENCH_PRESS")))),
                        new ProgramDayRequest(null, List.of(exercise(UUID.randomUUID())))));

        ResponseEntity<String> response =
                restTemplate.exchange(url("/api/programs"), HttpMethod.POST, authorized(token, request), String.class);
        assertThat(response.getStatusCode().is4xxClientError()).isTrue();

        ResponseEntity<List<ProgramSummaryResponse>> list = restTemplate.exchange(
                url("/api/programs"), HttpMethod.GET, authorized(token), new ParameterizedTypeReference<>() {});
        assertThat(list.getBody()).isEmpty();
        ResponseEntity<Map> workouts =
                restTemplate.exchange(url("/api/workouts"), HttpMethod.GET, authorized(token), Map.class);
        assertThat((List<?>) workouts.getBody().get("content")).isEmpty();
    }

    @Test
    void program_neverVisibleToAnotherUser() {
        String tokenA = registerAndGetToken("prog-a@example.com", "ProgA");
        String tokenB = registerAndGetToken("prog-b@example.com", "ProgB");
        CreateProgramRequest request = new CreateProgramRequest(
                "Privé", null, List.of(new ProgramDayRequest(null, List.of(exercise(exerciseId("SQUAT"))))));
        ProgramDetailResponse program = restTemplate
                .exchange(url("/api/programs"), HttpMethod.POST, authorized(tokenA, request), ProgramDetailResponse.class)
                .getBody();

        ResponseEntity<String> otherView = restTemplate.exchange(
                url("/api/programs/" + program.id()), HttpMethod.GET, authorized(tokenB), String.class);
        assertThat(otherView.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        ResponseEntity<String> otherDelete = restTemplate.exchange(
                url("/api/programs/" + program.id()), HttpMethod.DELETE, authorized(tokenB), String.class);
        assertThat(otherDelete.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void create_rejectsEmptyDays() {
        String token = registerAndGetToken("prog-empty@example.com", "ProgEmpty");
        CreateProgramRequest request = new CreateProgramRequest("Vide", null, List.of());
        ResponseEntity<String> response =
                restTemplate.exchange(url("/api/programs"), HttpMethod.POST, authorized(token, request), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    private static WorkoutExerciseRequest exercise(UUID exerciseId) {
        return new WorkoutExerciseRequest(exerciseId, null, null, null, null, null);
    }

    private UUID exerciseId(String code) {
        return UUID.fromString(LegacyExerciseFixtures.idOf(jdbcTemplate, code));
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
