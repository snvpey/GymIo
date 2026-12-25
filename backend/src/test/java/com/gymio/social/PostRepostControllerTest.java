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

/**
 * Reposts of notes and articles (GYM-222): only someone else's PUBLIC post of a public profile,
 * shown in the home feed of the reposter's followers with the post's own rules at every read.
 */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PostRepostControllerTest {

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

    private static final PublicProfileSettingsRequest PUBLIC =
            new PublicProfileSettingsRequest(true, false, false, false, false);
    private static final PublicProfileSettingsRequest PRIVATE =
            new PublicProfileSettingsRequest(false, false, false, false, false);

    @Test
    void publicPost_repostedOnce_showsInTheFeedOfTheReposterFollowers() {
        String author = registerAndGetToken("rp-a@example.com", "RpAuthorA");
        String reposter = registerAndGetToken("rp-b@example.com", "RpReposterB");
        String reader = registerAndGetToken("rp-c@example.com", "RpReaderC");
        updateSettings(author, PUBLIC);
        updateSettings(reposter, PUBLIC);
        follow(reader, "RpReposterB");
        String id = (String) create(author, note("Squat 5x5", "PUBLIC")).getBody().get("id");

        assertThat(get(reposter, id).getBody()).containsEntry("canRepost", true).containsEntry("repostsCount", 0);
        ResponseEntity<Map<String, Object>> reposted = call(reposter, HttpMethod.POST, "/api/posts/" + id + "/repost");
        assertThat(reposted.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(reposted.getBody()).containsEntry("repostsCount", 1).containsEntry("viewerReposted", true);
        // Twice is still one repost.
        assertThat(call(reposter, HttpMethod.POST, "/api/posts/" + id + "/repost").getBody())
                .containsEntry("repostsCount", 1);
        assertThat(get(reposter, id).getBody()).containsEntry("viewerReposted", true);

        List<Map<String, Object>> feed = homeFeed(reader);
        assertThat(feed).hasSize(1);
        assertThat(feed.get(0)).containsEntry("kind", "REPOST").containsEntry("repostedBy", "RpReposterB");
        assertThat((Map<String, Object>) feed.get(0).get("post")).containsEntry("id", id);

        // Taken back: gone from the feed.
        assertThat(call(reposter, HttpMethod.DELETE, "/api/posts/" + id + "/repost").getBody())
                .containsEntry("repostsCount", 0)
                .containsEntry("viewerReposted", false);
        assertThat(homeFeed(reader)).isEmpty();
    }

    @Test
    void followersOnlyPost_orOwnPost_cannotBeReposted() {
        String author = registerAndGetToken("rp-d@example.com", "RpAuthorD");
        String follower = registerAndGetToken("rp-e@example.com", "RpFollowerE");
        updateSettings(author, PUBLIC);
        follow(follower, "RpAuthorD");
        String followersOnly = (String) create(author, note("Pour mes abonnés", "FOLLOWERS")).getBody().get("id");
        String publicPost = (String) create(author, note("Pour tout le monde", "PUBLIC")).getBody().get("id");

        assertThat(get(follower, followersOnly).getBody()).containsEntry("canRepost", false);
        assertThat(call(follower, HttpMethod.POST, "/api/posts/" + followersOnly + "/repost").getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(get(author, publicPost).getBody()).containsEntry("canRepost", false);
        assertThat(call(author, HttpMethod.POST, "/api/posts/" + publicPost + "/repost").getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    @Test
    void repost_disappears_whenTheOriginalIsReportedDeletedOrNoLongerPublic_orABlockExists() {
        String author = registerAndGetToken("rp-f@example.com", "RpAuthorF");
        String reposter = registerAndGetToken("rp-g@example.com", "RpReposterG");
        String reader = registerAndGetToken("rp-h@example.com", "RpReaderH");
        String other = registerAndGetToken("rp-i@example.com", "RpReaderI");
        updateSettings(author, PUBLIC);
        updateSettings(reposter, PUBLIC);
        follow(reader, "RpReposterG");
        follow(other, "RpReposterG");
        String reported = (String) create(author, note("Signalé", "PUBLIC")).getBody().get("id");
        String deleted = (String) create(author, note("Supprimé", "PUBLIC")).getBody().get("id");
        call(reposter, HttpMethod.POST, "/api/posts/" + reported + "/repost");
        call(reposter, HttpMethod.POST, "/api/posts/" + deleted + "/repost");
        assertThat(homeFeed(reader)).hasSize(2);

        // Reported by the reader: gone for them only.
        report(reader, reported);
        assertThat(homeFeed(reader)).extracting(item -> (String) ((Map<?, ?>) item.get("post")).get("id")).containsExactly(deleted);
        assertThat(homeFeed(other)).hasSize(2);

        // Deleted by its author: gone for everyone (cascade).
        assertThat(call(author, HttpMethod.DELETE, "/api/posts/" + deleted).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(homeFeed(other)).extracting(item -> (String) ((Map<?, ?>) item.get("post")).get("id")).containsExactly(reported);

        // The reader of the repost blocks the author of the original: gone for them.
        block(other, "RpAuthorF");
        assertThat(homeFeed(other)).isEmpty();
    }

    @Test
    void repost_disappears_whenTheAuthorGoesPrivate() {
        String author = registerAndGetToken("rp-j@example.com", "RpAuthorJ");
        String reposter = registerAndGetToken("rp-k@example.com", "RpReposterK");
        String reader = registerAndGetToken("rp-l@example.com", "RpReaderL");
        updateSettings(author, PUBLIC);
        updateSettings(reposter, PUBLIC);
        follow(reader, "RpReposterK");
        String id = (String) create(author, note("Public puis privé", "PUBLIC")).getBody().get("id");
        call(reposter, HttpMethod.POST, "/api/posts/" + id + "/repost");
        assertThat(homeFeed(reader)).hasSize(1);

        updateSettings(author, PRIVATE);
        assertThat(homeFeed(reader)).isEmpty();
    }

    @Test
    void repostedBy_listsTheReadableReposts_mostRecentFirst() {
        String author = registerAndGetToken("rp-m@example.com", "RpAuthorM");
        String reposter = registerAndGetToken("rp-n@example.com", "RpReposterN");
        String reader = registerAndGetToken("rp-o@example.com", "RpReaderO");
        updateSettings(author, PUBLIC);
        updateSettings(reposter, PUBLIC);
        String first = (String) create(author, note("Premier", "PUBLIC")).getBody().get("id");
        String second = (String) create(author, note("Second", "PUBLIC")).getBody().get("id");
        String reported = (String) create(author, note("Signalé", "PUBLIC")).getBody().get("id");

        // Nothing reposted yet: an empty page, never an error.
        assertThat(repostedBy(reader, "RpReposterN")).isEmpty();

        call(reposter, HttpMethod.POST, "/api/posts/" + first + "/repost");
        call(reposter, HttpMethod.POST, "/api/posts/" + second + "/repost");
        call(reposter, HttpMethod.POST, "/api/posts/" + reported + "/repost");
        assertThat(repostedBy(reposter, "RpReposterN")).extracting(post -> (String) post.get("id"))
                .containsExactly(reported, second, first);

        // A post the reader reported is left out for them only.
        report(reader, reported);
        assertThat(repostedBy(reader, "RpReposterN")).extracting(post -> (String) post.get("id"))
                .containsExactly(second, first);
        assertThat(repostedBy(reposter, "RpReposterN")).hasSize(3);

        // Taken back: gone from the list.
        call(reposter, HttpMethod.DELETE, "/api/posts/" + second + "/repost");
        assertThat(repostedBy(reader, "RpReposterN")).extracting(post -> (String) post.get("id"))
                .containsExactly(first);
    }

    @Test
    void repostedBy_followsTheRulesOfTheProfileAndOfThePost() {
        String author = registerAndGetToken("rp-p@example.com", "RpAuthorP");
        String reposter = registerAndGetToken("rp-q@example.com", "RpReposterQ");
        String stranger = registerAndGetToken("rp-r@example.com", "RpStrangerR");
        String blocker = registerAndGetToken("rp-s@example.com", "RpBlockerS");
        updateSettings(author, PUBLIC);
        updateSettings(reposter, PUBLIC);
        String id = (String) create(author, note("Public", "PUBLIC")).getBody().get("id");
        call(reposter, HttpMethod.POST, "/api/posts/" + id + "/repost");
        assertThat(repostedBy(stranger, "RpReposterQ")).hasSize(1);

        // The reader blocked the author of the original: left out for them.
        block(blocker, "RpAuthorP");
        assertThat(repostedBy(blocker, "RpReposterQ")).isEmpty();

        // The reposter goes private: a stranger gets an empty page, the reposter still sees it.
        updateSettings(reposter, PRIVATE);
        assertThat(repostedBy(stranger, "RpReposterQ")).isEmpty();
        assertThat(repostedBy(reposter, "RpReposterQ")).hasSize(1);

        // The author goes private: the repost is gone for everyone.
        updateSettings(author, PRIVATE);
        assertThat(repostedBy(reposter, "RpReposterQ")).isEmpty();

        // Unknown account: not found.
        assertThat(call(stranger, HttpMethod.GET, "/api/posts/reposted-by?username=Personne").getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void kudosReceived_countsTheBravoOfOthers_andFollowsTheSessionsChoiceOnThePublicProfile() {
        String author = registerAndGetToken("rp-t@example.com", "RpAuthorT");
        String fan = registerAndGetToken("rp-u@example.com", "RpFanU");
        String other = registerAndGetToken("rp-v@example.com", "RpOtherV");
        updateSettings(author, PUBLIC);
        String id = (String) create(author, note("Bravo ?", "PUBLIC")).getBody().get("id");
        assertThat(call(author, HttpMethod.GET, "/api/social/me/stats").getBody()).containsEntry("kudosReceived", 0);

        call(fan, HttpMethod.POST, "/api/posts/" + id + "/kudos");
        call(other, HttpMethod.POST, "/api/posts/" + id + "/kudos");
        // One's own « Bravo » does not count.
        call(author, HttpMethod.POST, "/api/posts/" + id + "/kudos");
        assertThat(call(author, HttpMethod.GET, "/api/social/me/stats").getBody()).containsEntry("kudosReceived", 2);

        // On the public profile, only when the owner shows their sessions.
        assertThat(call(fan, HttpMethod.GET, "/api/profiles/by-username?username=RpAuthorT").getBody())
                .containsEntry("kudosReceived", null);
        updateSettings(author, new PublicProfileSettingsRequest(true, true, false, false, false));
        assertThat(call(fan, HttpMethod.GET, "/api/profiles/by-username?username=RpAuthorT").getBody())
                .containsEntry("kudosReceived", 2);

        call(other, HttpMethod.DELETE, "/api/posts/" + id + "/kudos");
        assertThat(call(author, HttpMethod.GET, "/api/social/me/stats").getBody()).containsEntry("kudosReceived", 1);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> repostedBy(String token, String username) {
        ResponseEntity<Map<String, Object>> response =
                call(token, HttpMethod.GET, "/api/posts/reposted-by?username=" + username + "&size=20");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return (List<Map<String, Object>>) response.getBody().get("content");
    }

    private static Map<String, Object> note(String body, String visibility) {
        Map<String, Object> request = new HashMap<>();
        request.put("type", "NOTE");
        request.put("body", body);
        request.put("visibility", visibility);
        return request;
    }

    private ResponseEntity<Map<String, Object>> create(String token, Map<String, Object> request) {
        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url("/api/posts"), HttpMethod.POST, authorized(token, request), new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response;
    }

    private ResponseEntity<Map<String, Object>> get(String token, String id) {
        return call(token, HttpMethod.GET, "/api/posts/" + id);
    }

    private ResponseEntity<Map<String, Object>> call(String token, HttpMethod method, String path) {
        return restTemplate.exchange(url(path), method, authorized(token, null), new ParameterizedTypeReference<>() {});
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> homeFeed(String token) {
        ResponseEntity<Map<String, Object>> response = call(token, HttpMethod.GET, "/api/social/home-feed?size=20");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return (List<Map<String, Object>>) response.getBody().get("items");
    }

    private void report(String token, String id) {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/posts/" + id + "/report"), HttpMethod.POST, authorized(token, Map.of("reason", "Spam")), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    }

    private void follow(String token, String username) {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/social/follows?username=" + username), HttpMethod.POST, authorized(token, Map.of()), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private void block(String token, String username) {
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/social/blocks?username=" + username), HttpMethod.POST, authorized(token, Map.of()), String.class);
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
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
