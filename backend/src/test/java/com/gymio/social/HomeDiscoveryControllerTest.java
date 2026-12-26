package com.gymio.social;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.social.dto.PublicProfileSettingsRequest;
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

/**
 * What a new account discovers on Home (GYM-224). « Personnes à suivre »: only public profiles,
 * never oneself, an account already followed, blocked either way or reported. « À découvrir »:
 * only PUBLIC posts of public profiles the viewer does not follow, with the same block, report
 * and visibility checks as the feed. Its own database, so the accounts and posts of the other test
 * classes do not get in the lists.
 */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class HomeDiscoveryControllerTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    private static final PublicProfileSettingsRequest PUBLIC =
            new PublicProfileSettingsRequest(true, false, false, false, false);

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Test
    void suggestions_leaveOutPrivateFollowedBlockedAndReportedAccounts() {
        String viewer = registerAndGetToken("sg-v@example.com", "SgViewer");
        // Nobody else yet (the accounts of the limit test aside): an empty list, never an error.
        assertThat(names(viewer)).isEmpty();

        String candidate = registerAndGetToken("sg-a@example.com", "SgCandidate");
        String followed = registerAndGetToken("sg-b@example.com", "SgFollowed");
        // GYM-231: a new account is public by default, this one goes private.
        updateSettings(registerAndGetToken("sg-c@example.com", "SgPrivate"), new PublicProfileSettingsRequest(false, false, false, false, false));
        String blocked = registerAndGetToken("sg-d@example.com", "SgBlocked");
        String blocker = registerAndGetToken("sg-e@example.com", "SgBlocker");
        String reported = registerAndGetToken("sg-f@example.com", "SgReported");
        for (String token : List.of(viewer, candidate, followed, blocked, blocker, reported)) {
            updateSettings(token, PUBLIC);
        }
        put(candidate, "/api/users/me/bio", Map.of("bio", "Jambes le lundi."));
        post(viewer, "/api/social/follows?username=SgFollowed", Map.of());
        post(viewer, "/api/social/blocks?username=SgBlocked", Map.of());
        post(blocker, "/api/social/blocks?username=SgViewer", Map.of());
        post(viewer, "/api/profiles/report?username=SgReported", Map.of("reason", "Spam"));

        assertThat(names(viewer)).containsExactly("SgCandidate");
        assertThat(suggestions(viewer, 20))
                .filteredOn(profile -> "SgCandidate".equals(profile.get("username")))
                .singleElement()
                .satisfies(profile -> assertThat(profile).containsEntry("bio", "Jambes le lundi."));

        // Followed from the suggestions: no longer suggested.
        post(viewer, "/api/social/follows?username=SgCandidate", Map.of());
        assertThat(names(viewer)).isEmpty();

        // The other accounts see the viewer (public), but never themselves.
        assertThat(names(candidate)).contains("SgViewer", "SgFollowed").doesNotContain("SgCandidate", "SgPrivate");
    }

    @Test
    void suggestions_respectTheLimit() {
        String viewer = registerAndGetToken("sg-l0@example.com", "SgLimitViewer");
        for (int i = 1; i <= 3; i++) {
            updateSettings(registerAndGetToken("sg-l" + i + "@example.com", "SgLimit" + i), PUBLIC);
        }
        assertThat(suggestions(viewer, 2)).hasSize(2);
        assertThat(suggestions(viewer, 0)).hasSize(1);
    }

    @Test
    void discover_showsOnlyPublicPostsOfAccountsNotFollowed() {
        String viewer = registerAndGetToken("dc-v@example.com", "DcViewer");
        String author = registerAndGetToken("dc-a@example.com", "DcAuthor");
        String followed = registerAndGetToken("dc-b@example.com", "DcFollowed");
        String blocked = registerAndGetToken("dc-c@example.com", "DcBlocked");
        for (String token : List.of(viewer, author, followed, blocked)) {
            updateSettings(token, PUBLIC);
        }
        createPost(author, "dc public", "PUBLIC");
        createPost(author, "dc abonnés", "FOLLOWERS");
        String reported = createPost(author, "dc signalé", "PUBLIC");
        createPost(followed, "dc suivi", "PUBLIC");
        createPost(blocked, "dc bloqué", "PUBLIC");
        createPost(viewer, "dc le mien", "PUBLIC");
        post(viewer, "/api/social/follows?username=DcFollowed", Map.of());
        post(blocked, "/api/social/blocks?username=DcViewer", Map.of());
        post(viewer, "/api/posts/" + reported + "/report", Map.of("reason", "Spam"));

        List<Map<String, Object>> posts = discover(viewer);
        assertThat(posts).extracting(item -> item.get("body")).containsExactly("dc public");
        assertThat(posts.get(0)).containsEntry("authorUsername", "DcAuthor");

        // Someone else still sees the reported post, and the viewer's own.
        assertThat(discover(followed)).extracting(item -> item.get("body"))
                .contains("dc public", "dc signalé", "dc le mien")
                .doesNotContain("dc abonnés", "dc suivi");

        // The author goes private: their posts leave « À découvrir ».
        updateSettings(author, new PublicProfileSettingsRequest(false, false, false, false, false));
        assertThat(discover(viewer)).isEmpty();
    }

    private String createPost(String token, String body, String visibility) {
        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url("/api/posts"),
                HttpMethod.POST,
                authorized(token, Map.of("type", "NOTE", "body", body, "visibility", visibility)),
                new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) response.getBody().get("id");
    }

    /** Bodies of « À découvrir », the posts of the other tests of this class left out. */
    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> discover(String token) {
        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url("/api/posts/discover?size=50"), HttpMethod.GET, authorized(token, null), new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return ((List<Map<String, Object>>) response.getBody().get("content")).stream()
                .filter(item -> String.valueOf(item.get("body")).startsWith("dc "))
                .toList();
    }

    /** User names suggested, the accounts of the other tests of this class left out (same database). */
    private List<String> names(String token) {
        return suggestions(token, 20).stream()
                .map(profile -> (String) profile.get("username"))
                .filter(name -> name.startsWith("Sg") && !name.startsWith("SgLimit"))
                .toList();
    }

    private List<Map<String, Object>> suggestions(String token, int limit) {
        ResponseEntity<List<Map<String, Object>>> response = restTemplate.exchange(
                url("/api/profiles/suggestions?limit=" + limit),
                HttpMethod.GET,
                authorized(token, null),
                new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private void post(String token, String path, Object body) {
        ResponseEntity<String> response =
                restTemplate.exchange(url(path), HttpMethod.POST, authorized(token, body), String.class);
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
    }

    private void put(String token, String path, Object body) {
        ResponseEntity<String> response =
                restTemplate.exchange(url(path), HttpMethod.PUT, authorized(token, body), String.class);
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
    }

    private void updateSettings(String token, PublicProfileSettingsRequest request) {
        put(token, "/api/users/me/public-profile", request);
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
