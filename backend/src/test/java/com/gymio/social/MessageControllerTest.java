package com.gymio.social;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.social.dto.PublicProfileSettingsRequest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Private messages (GYM-203): mutual follows only, a block cuts the conversation, reports, unread. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class MessageControllerTest {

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
    void messages_onlyBetweenMutualFollows_withUnreadCounts() {
        String ana = registerAndGetToken("dm-a@example.com", "DmAna");
        String bob = registerAndGetToken("dm-b@example.com", "DmBob");
        updateSettings(ana, new PublicProfileSettingsRequest(true, false, false, false, false));
        updateSettings(bob, new PublicProfileSettingsRequest(true, false, false, false, false));

        follow(ana, "DmBob");
        assertThat(call(ana, HttpMethod.POST, "/api/messages/conversations?username=DmBob", null).getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        follow(bob, "DmAna");
        ResponseEntity<Map<String, Object>> opened = call(ana, HttpMethod.POST, "/api/messages/conversations?username=DmBob", null);
        assertThat(opened.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(opened.getBody()).containsEntry("username", "DmBob").containsEntry("canSend", true);
        String id = (String) opened.getBody().get("id");
        // Same pair, same conversation, whoever opens it.
        assertThat(call(bob, HttpMethod.POST, "/api/messages/conversations?username=DmAna", null).getBody())
                .containsEntry("id", id);

        ResponseEntity<Map<String, Object>> sent =
                call(ana, HttpMethod.POST, "/api/messages/conversations/" + id + "/messages", Map.of("body", "Séance demain ?"));
        assertThat(sent.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(sent.getBody()).containsEntry("mine", true);

        assertThat(call(bob, HttpMethod.GET, "/api/messages/unread-count", null).getBody()).containsEntry("unreadCount", 1);
        ResponseEntity<Map<String, Object>> read = call(bob, HttpMethod.GET, "/api/messages/conversations/" + id, null);
        assertThat((List<?>) read.getBody().get("messages")).hasSize(1);
        assertThat(call(bob, HttpMethod.GET, "/api/messages/unread-count", null).getBody()).containsEntry("unreadCount", 0);
    }

    @Test
    void outsider_cannotReadOrWrite_andABlockCutsTheConversation() {
        String cleo = registerAndGetToken("dm-c@example.com", "DmCleo");
        String dan = registerAndGetToken("dm-d@example.com", "DmDan");
        String eve = registerAndGetToken("dm-e@example.com", "DmEve");
        updateSettings(cleo, new PublicProfileSettingsRequest(true, false, false, false, false));
        updateSettings(dan, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(cleo, "DmDan");
        follow(dan, "DmCleo");
        String id = (String) call(cleo, HttpMethod.POST, "/api/messages/conversations?username=DmDan", null).getBody().get("id");
        call(cleo, HttpMethod.POST, "/api/messages/conversations/" + id + "/messages", Map.of("body", "Salut"));

        assertThat(call(eve, HttpMethod.GET, "/api/messages/conversations/" + id, null).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(call(eve, HttpMethod.POST, "/api/messages/conversations/" + id + "/messages", Map.of("body", "Hé"))
                        .getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<String> block = restTemplate.exchange(
                url("/api/social/blocks?username=DmCleo"), HttpMethod.POST, authorized(dan, Map.of()), String.class);
        assertThat(block.getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(call(cleo, HttpMethod.GET, "/api/messages/conversations/" + id, null).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(call(cleo, HttpMethod.POST, "/api/messages/conversations/" + id + "/messages", Map.of("body", "?"))
                        .getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(conversations(cleo)).isEmpty();
    }

    @Test
    void reportedMessage_disappearsForItsReporter_andOwnMessagesCannotBeReported() {
        String finn = registerAndGetToken("dm-f@example.com", "DmFinn");
        String gina = registerAndGetToken("dm-g@example.com", "DmGina");
        updateSettings(finn, new PublicProfileSettingsRequest(true, false, false, false, false));
        updateSettings(gina, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(finn, "DmGina");
        follow(gina, "DmFinn");
        String id = (String) call(finn, HttpMethod.POST, "/api/messages/conversations?username=DmGina", null).getBody().get("id");
        String messageId = (String) call(finn, HttpMethod.POST, "/api/messages/conversations/" + id + "/messages", Map.of("body", "Spam"))
                .getBody()
                .get("id");

        assertThat(call(finn, HttpMethod.POST, "/api/messages/" + messageId + "/report", Map.of()).getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(call(gina, HttpMethod.POST, "/api/messages/" + messageId + "/report", Map.of("reason", "Spam")).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        assertThat((List<?>) call(gina, HttpMethod.GET, "/api/messages/conversations/" + id, null).getBody().get("messages"))
                .isEmpty();
        assertThat((List<?>) call(finn, HttpMethod.GET, "/api/messages/conversations/" + id, null).getBody().get("messages"))
                .hasSize(1);
    }

    @SuppressWarnings("unchecked")
    private List<Object> conversations(String token) {
        ResponseEntity<List<Object>> response = restTemplate.exchange(
                url("/api/messages/conversations"), HttpMethod.GET, authorized(token, null), new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private ResponseEntity<Map<String, Object>> call(String token, HttpMethod method, String path, Object body) {
        return restTemplate.exchange(url(path), method, authorized(token, body), new ParameterizedTypeReference<>() {});
    }

    @SuppressWarnings("unchecked")
    private List<Object> comments(String token, String postId) {
        ResponseEntity<List<Object>> response = restTemplate.exchange(
                url("/api/posts/" + postId + "/comments"),
                HttpMethod.GET,
                authorized(token, null),
                new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }


    @Test
    void messagesRequireASignedInUser() {
        ResponseEntity<String> response = restTemplate.getForEntity(url("/api/messages/conversations"), String.class);
        assertThat(response.getStatusCode().value()).isIn(401, 403);
    }

    private static Map<String, Object> note(String body) {
        Map<String, Object> request = new HashMap<>();
        request.put("type", "NOTE");
        // GYM-231: new accounts post PUBLIC by default, these tests keep the former default.
        request.put("visibility", "FOLLOWERS");
        request.put("body", body);
        return request;
    }

    private static Map<String, Object> article(String title, String body) {
        Map<String, Object> request = new HashMap<>();
        request.put("type", "ARTICLE");
        // GYM-231: new accounts post PUBLIC by default, these tests keep the former default.
        request.put("visibility", "FOLLOWERS");
        request.put("title", title);
        request.put("body", body);
        return request;
    }

    private ResponseEntity<Map<String, Object>> create(String token, Map<String, Object> request) {
        return restTemplate.exchange(
                url("/api/posts"), HttpMethod.POST, authorized(token, request), new ParameterizedTypeReference<>() {});
    }

    private ResponseEntity<Map<String, Object>> get(String token, String id) {
        return restTemplate.exchange(
                url("/api/posts/" + id), HttpMethod.GET, authorized(token, null), new ParameterizedTypeReference<>() {});
    }

    @SuppressWarnings("unchecked")
    private List<Object> byAuthor(String token, String username) {
        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url("/api/posts/by-author?username=" + username),
                HttpMethod.GET,
                authorized(token, null),
                new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return (List<Object>) response.getBody().get("content");
    }

    private ResponseEntity<String> report(String token, String id) {
        return restTemplate.exchange(
                url("/api/posts/" + id + "/report"), HttpMethod.POST, authorized(token, Map.of("reason", "Spam")), String.class);
    }

    private void follow(String token, String username) {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/social/follows?username=" + username), HttpMethod.POST, authorized(token, Map.of()), String.class);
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
