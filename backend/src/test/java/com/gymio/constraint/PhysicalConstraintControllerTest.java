package com.gymio.constraint;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.constraint.dto.PhysicalConstraintsRequest;
import com.gymio.constraint.dto.PhysicalConstraintsResponse;
import com.gymio.privacy.dto.ConsentUpdateRequest;
import java.util.List;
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
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** KAN-76: consent-gated storage, revocation deletes, export includes, users are isolated. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PhysicalConstraintControllerTest {

    private static final String PATH = "/api/users/me/physical-constraints";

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
    void replace_isRefusedWithoutConsent() {
        String token = registerAndGetToken("pc-noconsent@example.com", "NoConsent");

        ResponseEntity<String> response = restTemplate.exchange(
                url(PATH), HttpMethod.PUT, authorized(token, new PhysicalConstraintsRequest(List.of(BodyArea.ANKLE))), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody()).contains(PhysicalConstraintService.CONSENT_REQUIRED_ERROR);

        PhysicalConstraintsResponse state = get(token);
        assertThat(state.consentGranted()).isFalse();
        assertThat(state.bodyAreas()).isEmpty();
        assertThat(state.availableBodyAreas()).containsExactly(BodyArea.values());
    }

    @Test
    void replace_withConsent_storesDistinctAreasAndExportContainsThem() {
        String token = registerAndGetToken("pc-consent@example.com", "Consent");
        setConsent(token, true);

        ResponseEntity<PhysicalConstraintsResponse> response = restTemplate.exchange(
                url(PATH),
                HttpMethod.PUT,
                authorized(token, new PhysicalConstraintsRequest(List.of(BodyArea.KNEE, BodyArea.ANKLE, BodyArea.KNEE))),
                PhysicalConstraintsResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().consentGranted()).isTrue();
        assertThat(response.getBody().bodyAreas()).containsExactlyInAnyOrder(BodyArea.ANKLE, BodyArea.KNEE);

        ResponseEntity<Map> export =
                restTemplate.exchange(url("/api/privacy/export"), HttpMethod.GET, authorized(token), Map.class);
        assertThat((List<Object>) export.getBody().get("physicalConstraints")).containsExactlyInAnyOrder("ANKLE", "KNEE");
    }

    @Test
    void replace_rejectsUnknownBodyArea() {
        String token = registerAndGetToken("pc-unknown@example.com", "Unknown");
        setConsent(token, true);

        ResponseEntity<String> response = restTemplate.exchange(
                url(PATH), HttpMethod.PUT, authorized(token, Map.of("bodyAreas", List.of("LEFT_PINKY"))), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void revokingConsent_deletesStoredConstraints() {
        String token = registerAndGetToken("pc-revoke@example.com", "Revoke");
        setConsent(token, true);
        restTemplate.exchange(
                url(PATH), HttpMethod.PUT, authorized(token, new PhysicalConstraintsRequest(List.of(BodyArea.SHOULDER))), String.class);

        setConsent(token, false);

        PhysicalConstraintsResponse state = get(token);
        assertThat(state.consentGranted()).isFalse();
        assertThat(state.bodyAreas()).isEmpty();
    }

    @Test
    void delete_removesConstraintsAndKeepsConsent() {
        String token = registerAndGetToken("pc-delete@example.com", "Delete");
        setConsent(token, true);
        restTemplate.exchange(
                url(PATH), HttpMethod.PUT, authorized(token, new PhysicalConstraintsRequest(List.of(BodyArea.WRIST))), String.class);

        ResponseEntity<Void> deleted = restTemplate.exchange(url(PATH), HttpMethod.DELETE, authorized(token), Void.class);

        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        PhysicalConstraintsResponse state = get(token);
        assertThat(state.bodyAreas()).isEmpty();
        assertThat(state.consentGranted()).isTrue();
    }

    @Test
    void constraints_neverLeakToAnotherUser() {
        String tokenA = registerAndGetToken("pc-a@example.com", "PcA");
        String tokenB = registerAndGetToken("pc-b@example.com", "PcB");
        setConsent(tokenA, true);
        restTemplate.exchange(
                url(PATH), HttpMethod.PUT, authorized(tokenA, new PhysicalConstraintsRequest(List.of(BodyArea.NECK))), String.class);

        assertThat(get(tokenB).bodyAreas()).isEmpty();
    }

    private PhysicalConstraintsResponse get(String token) {
        return restTemplate.exchange(url(PATH), HttpMethod.GET, authorized(token), PhysicalConstraintsResponse.class).getBody();
    }

    private void setConsent(String token, boolean granted) {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/privacy/consents/" + PhysicalConstraintService.CONSENT_TYPE),
                HttpMethod.PUT,
                authorized(token, new ConsentUpdateRequest(granted)),
                String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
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
