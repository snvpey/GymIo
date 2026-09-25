package com.gymio.user;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.Sex;
import com.gymio.user.dto.BodyMeasurementRequest;
import com.gymio.user.dto.BodyMeasurementResponse;
import com.gymio.user.dto.UpdateProfileRequest;
import com.gymio.user.dto.UserProfileResponse;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class UserControllerTest {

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

    @Test
    void profile_getUpdateAndRecordMeasurement_fullFlow() {
        String token = registerAndGetToken("gina@example.com", "Gina");

        ResponseEntity<UserProfileResponse> initialProfile =
                restTemplate.exchange(url("/api/users/me"), HttpMethod.GET, authorized(token), UserProfileResponse.class);
        assertThat(initialProfile.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(initialProfile.getBody().displayName()).isEqualTo("Gina");
        assertThat(initialProfile.getBody().latestWeightKg()).isNull();

        UpdateProfileRequest update = new UpdateProfileRequest(
                "Gina B.", null, null, LocalDate.of(1998, 3, 15), Sex.FEMALE, ExperienceLevel.BEGINNER);
        ResponseEntity<UserProfileResponse> updated = restTemplate.exchange(
                url("/api/users/me"), HttpMethod.PUT, authorized(token, update), UserProfileResponse.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(updated.getBody().displayName()).isEqualTo("Gina B.");
        assertThat(updated.getBody().sex()).isEqualTo(Sex.FEMALE);

        BodyMeasurementRequest measurement =
                new BodyMeasurementRequest(new BigDecimal("62.5"), new BigDecimal("168"), null, null, null);
        ResponseEntity<BodyMeasurementResponse> recorded = restTemplate.exchange(
                url("/api/users/me/body-measurements"), HttpMethod.POST, authorized(token, measurement), BodyMeasurementResponse.class);
        assertThat(recorded.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<UserProfileResponse> profileAfterMeasurement = restTemplate.exchange(
                url("/api/users/me"), HttpMethod.GET, authorized(token), UserProfileResponse.class);
        assertThat(profileAfterMeasurement.getBody().latestWeightKg()).isEqualTo(new BigDecimal("62.5"));

        ResponseEntity<Map> history = restTemplate.exchange(
                url("/api/users/me/body-measurements"), HttpMethod.GET, authorized(token), Map.class);
        assertThat(history.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat((java.util.List<?>) history.getBody().get("content")).hasSize(1);
    }

    @Test
    void recordBodyMeasurement_rejectsEmptyPayload() {
        String token = registerAndGetToken("hank@example.com", "Hank");

        BodyMeasurementRequest empty = new BodyMeasurementRequest(null, null, null, null, null);
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/users/me/body-measurements"), HttpMethod.POST, authorized(token, empty), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody()).contains("body-measurement.empty");
    }

    @Test
    void profile_neverLeaksAnotherUsersData() {
        String tokenA = registerAndGetToken("ivy@example.com", "Ivy");
        String tokenB = registerAndGetToken("jack@example.com", "Jack");

        restTemplate.exchange(
                url("/api/users/me"),
                HttpMethod.PUT,
                authorized(tokenA, new UpdateProfileRequest("Ivy Updated", null, null, null, null, null)),
                UserProfileResponse.class);

        ResponseEntity<UserProfileResponse> profileB = restTemplate.exchange(
                url("/api/users/me"), HttpMethod.GET, authorized(tokenB), UserProfileResponse.class);

        assertThat(profileB.getBody().displayName()).isEqualTo("Jack");
        assertThat(profileB.getBody().email()).isEqualTo("jack@example.com");
    }

    private String registerAndGetToken(String email, String displayName) {
        AuthResponse response = restTemplate
                .postForEntity(url("/api/auth/register"), new RegisterRequest(email, "password123", "Test", "User", displayName, null, null, null, null, null, null), AuthResponse.class)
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
        headers.setContentType(org.springframework.http.MediaType.APPLICATION_JSON);
        return new HttpEntity<>(body, headers);
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }
}
