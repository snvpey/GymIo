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

/** « Bravo » and comments on notes and articles (GYM-220): same readers as the post, moderation. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PostInteractionControllerTest {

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
    void followersPost_kudosAndComments_forTheAuthorAndAcceptedFollowersOnly() {
        String author = registerAndGetToken("pi-a@example.com", "PiAuthorA");
        String follower = registerAndGetToken("pi-b@example.com", "PiFollowerB");
        String stranger = registerAndGetToken("pi-c@example.com", "PiStrangerC");
        updateSettings(author, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(follower, "PiAuthorA");
        String id = (String) create(author, note("Jambes faites")).getBody().get("id");

        ResponseEntity<Map<String, Object>> kudos = call(follower, HttpMethod.POST, "/api/posts/" + id + "/kudos", null);
        assertThat(kudos.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(kudos.getBody()).containsEntry("kudosCount", 1).containsEntry("viewerGaveKudos", true);
        // Twice is still one « Bravo ».
        assertThat(call(follower, HttpMethod.POST, "/api/posts/" + id + "/kudos", null).getBody()).containsEntry("kudosCount", 1);

        ResponseEntity<Map<String, Object>> comment =
                call(follower, HttpMethod.POST, "/api/posts/" + id + "/comments", Map.of("body", "Bravo !"));
        assertThat(comment.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(comment.getBody()).containsEntry("authorUsername", "PiFollowerB").containsEntry("mine", true);

        assertThat(get(author, id).getBody())
                .containsEntry("kudosCount", 1)
                .containsEntry("viewerGaveKudos", false)
                .containsEntry("commentsCount", 1);
        assertThat(comments(author, id)).hasSize(1);

        assertThat(call(stranger, HttpMethod.POST, "/api/posts/" + id + "/kudos", null).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(call(stranger, HttpMethod.POST, "/api/posts/" + id + "/comments", Map.of("body", "Hé"))
                        .getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(call(stranger, HttpMethod.GET, "/api/posts/" + id + "/comments", null).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<Map<String, Object>> removed = call(follower, HttpMethod.DELETE, "/api/posts/" + id + "/kudos", null);
        assertThat(removed.getBody()).containsEntry("kudosCount", 0).containsEntry("viewerGaveKudos", false);
    }

    @Test
    void reportedComment_disappearsForItsReporter_andOnlyItsAuthorOrThePostAuthorDeletesIt() {
        String author = registerAndGetToken("pi-d@example.com", "PiAuthorD");
        String writer = registerAndGetToken("pi-e@example.com", "PiWriterE");
        String reader = registerAndGetToken("pi-f@example.com", "PiReaderF");
        updateSettings(author, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(writer, "PiAuthorD");
        follow(reader, "PiAuthorD");
        String id = (String) create(author, note("Dos et biceps")).getBody().get("id");
        String commentId = (String) call(writer, HttpMethod.POST, "/api/posts/" + id + "/comments", Map.of("body", "Pas mal"))
                .getBody()
                .get("id");

        assertThat(call(writer, HttpMethod.POST, "/api/posts/" + id + "/comments/" + commentId + "/report", Map.of())
                        .getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(call(reader, HttpMethod.POST, "/api/posts/" + id + "/comments/" + commentId + "/report", Map.of("reason", "Spam"))
                        .getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(comments(reader, id)).isEmpty();
        assertThat(comments(author, id)).hasSize(1);

        assertThat(call(reader, HttpMethod.DELETE, "/api/posts/" + id + "/comments/" + commentId, null).getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(call(author, HttpMethod.DELETE, "/api/posts/" + id + "/comments/" + commentId, null).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(comments(author, id)).isEmpty();
    }

    @Test
    void blockedAccount_cannotReactAnymore_andItsCommentsAreHidden() {
        String author = registerAndGetToken("pi-g@example.com", "PiAuthorG");
        String other = registerAndGetToken("pi-h@example.com", "PiOtherH");
        updateSettings(author, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(other, "PiAuthorG");
        String id = (String) create(author, note("Pecs")).getBody().get("id");
        call(other, HttpMethod.POST, "/api/posts/" + id + "/comments", Map.of("body", "Top"));

        ResponseEntity<String> block = restTemplate.exchange(
                url("/api/social/blocks?username=PiOtherH"), HttpMethod.POST, authorized(author, Map.of()), String.class);
        assertThat(block.getStatusCode().is2xxSuccessful()).isTrue();

        assertThat(comments(author, id)).isEmpty();
        assertThat(call(other, HttpMethod.POST, "/api/posts/" + id + "/kudos", null).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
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
    void postsRequireASignedInUser() {
        ResponseEntity<String> response = restTemplate.postForEntity(url("/api/posts"), note("Anonyme"), String.class);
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
