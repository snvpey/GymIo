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

/** Notes and articles (GYM-202): who reads, who edits, moderation. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PostControllerTest {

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
    void followersPost_isReadByTheAuthorAndAcceptedFollowersOnly() {
        String author = registerAndGetToken("post-a@example.com", "PostAuthorA");
        String follower = registerAndGetToken("post-b@example.com", "PostFollowerB");
        String stranger = registerAndGetToken("post-c@example.com", "PostStrangerC");
        updateSettings(author, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(follower, "PostAuthorA");

        Map<String, Object> created = create(author, note("Séance jambes au top")).getBody();
        String id = (String) created.get("id");
        assertThat(created).containsEntry("visibility", "FOLLOWERS").containsEntry("mine", true);
        assertThat(created.get("readingMinutes")).isNull();

        assertThat(get(follower, id).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(get(follower, id).getBody()).containsEntry("mine", false).containsEntry("authorUsername", "PostAuthorA");
        assertThat(get(stranger, id).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(byAuthor(follower, "PostAuthorA")).hasSize(1);
        assertThat(byAuthor(stranger, "PostAuthorA")).isEmpty();
    }

    @Test
    void publicPost_needsAPublicProfile_andIsReadByAnyone() {
        String author = registerAndGetToken("post-d@example.com", "PostAuthorD");
        String stranger = registerAndGetToken("post-e@example.com", "PostStrangerE");
        Map<String, Object> request = note("Bonjour tout le monde");
        request.put("visibility", "PUBLIC");
        // GYM-231: public by default, so the author goes private first.
        updateSettings(author, new PublicProfileSettingsRequest(false, false, false, false, false));

        assertThat(create(author, request).getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        updateSettings(author, new PublicProfileSettingsRequest(true, false, false, false, false));
        String id = (String) create(author, request).getBody().get("id");
        assertThat(get(stranger, id).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(byAuthor(stranger, "PostAuthorD")).hasSize(1);

        // Back to a private profile: the public post is for followers only again.
        updateSettings(author, new PublicProfileSettingsRequest(false, false, false, false, false));
        assertThat(get(stranger, id).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void onlyTheAuthorEditsOrDeletes() {
        String author = registerAndGetToken("post-f@example.com", "PostAuthorF");
        String other = registerAndGetToken("post-g@example.com", "PostOtherG");
        updateSettings(author, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(other, "PostAuthorF");
        String id = (String) create(author, article("Mon programme", "Trois séances par semaine.")).getBody().get("id");

        ResponseEntity<String> otherEdit = restTemplate.exchange(
                url("/api/posts/" + id), HttpMethod.PUT, authorized(other, article("Pirate", "Texte")), String.class);
        ResponseEntity<String> otherDelete =
                restTemplate.exchange(url("/api/posts/" + id), HttpMethod.DELETE, authorized(other, Map.of()), String.class);
        assertThat(otherEdit.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(otherDelete.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<Map<String, Object>> edited = restTemplate.exchange(
                url("/api/posts/" + id),
                HttpMethod.PUT,
                authorized(author, article("Mon programme v2", "Quatre séances par semaine.")),
                new ParameterizedTypeReference<>() {});
        assertThat(edited.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(edited.getBody()).containsEntry("title", "Mon programme v2");
        assertThat(edited.getBody().get("updatedAt")).isNotNull();
        assertThat(edited.getBody().get("readingMinutes")).isEqualTo(1);

        ResponseEntity<String> deleted =
                restTemplate.exchange(url("/api/posts/" + id), HttpMethod.DELETE, authorized(author, Map.of()), String.class);
        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(get(author, id).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void reportHidesThePostForTheReporter_andBlockHidesTheAuthor() {
        String author = registerAndGetToken("post-h@example.com", "PostAuthorH");
        String reporter = registerAndGetToken("post-i@example.com", "PostReporterI");
        String blocker = registerAndGetToken("post-j@example.com", "PostBlockerJ");
        updateSettings(author, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(reporter, "PostAuthorH");
        follow(blocker, "PostAuthorH");
        String id = (String) create(author, note("Un post")).getBody().get("id");

        assertThat(report(author, id).getStatusCode().is4xxClientError()).isTrue();
        assertThat(report(reporter, id).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(report(reporter, id).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(get(reporter, id).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(byAuthor(reporter, "PostAuthorH")).isEmpty();

        restTemplate.exchange(
                url("/api/social/blocks?username=PostAuthorH"), HttpMethod.POST, authorized(blocker, Map.of()), String.class);
        assertThat(get(blocker, id).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void contentRules_perType() {
        String author = registerAndGetToken("post-k@example.com", "PostAuthorK");
        Map<String, Object> longNote = note("x".repeat(501));
        Map<String, Object> noteWithTitle = note("Texte");
        noteWithTitle.put("title", "Titre");
        Map<String, Object> articleWithoutTitle = article(null, "Corps");
        Map<String, Object> empty = note("   ");

        assertThat(create(author, longNote).getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(create(author, noteWithTitle).getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(create(author, articleWithoutTitle).getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(create(author, empty).getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        Map<String, Object> externalImage = note("Avec image");
        externalImage.put("imageUrl", "https://example.com/photo.jpg");
        assertThat(create(author, externalImage).getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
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
