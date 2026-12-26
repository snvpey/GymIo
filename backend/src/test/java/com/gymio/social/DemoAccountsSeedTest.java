package com.gymio.social;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.RegisterRequest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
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

/**
 * GYM-233: the GymIo demo accounts of migration 062 (context "demo", turned on here only). A new
 * account sees them in « Personnes à suivre » and their posts in « À découvrir », always flagged as
 * demo for the « Compte GymIo » badge. They cannot sign in, act on no real account, and their
 * removal in one statement takes their posts with them. Its own database.
 */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class DemoAccountsSeedTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.liquibase.contexts", () -> "demo");
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    @Order(1)
    void seed_createsFortyPublicDemoAccountsWithTwoToFivePublicPostsEach() {
        assertThat(count("select count(*) from users where demo_account")).isEqualTo(40);
        assertThat(count("select count(*) from users where demo_account and not public_profile")).isZero();
        assertThat(count("select count(*) from users where demo_account and bio not like '%équipe GymIo%'")).isZero();
        assertThat(count("select count(*) from users where demo_account and avatar_url not like 'gymio-avatar:%'"))
                .isZero();
        assertThat(count("select count(*) from posts p join users u on u.id = p.author_id"
                        + " where u.demo_account and p.visibility <> 'PUBLIC'"))
                .isZero();
        List<Long> postsPerAccount = jdbcTemplate.queryForList(
                "select count(p.id) from users u left join posts p on p.author_id = u.id where u.demo_account group by u.id",
                Long.class);
        assertThat(postsPerAccount).hasSize(40).allSatisfy(posts -> assertThat(posts).isBetween(2L, 5L));
        // No body data at all for these accounts.
        assertThat(count("select count(*) from body_measurements b join users u on u.id = b.user_id where u.demo_account"))
                .isZero();
    }

    @Test
    @Order(2)
    void newAccount_seesDemoAccountsInSuggestionsAndTheirPostsInDiscover_withTheDemoFlag() {
        String viewer = registerAndGetToken("demo-viewer@example.com", "DemoViewer");

        List<Map<String, Object>> suggestions = getList(viewer, "/api/profiles/suggestions?limit=10");
        assertThat(suggestions).isNotEmpty().allSatisfy(profile -> assertThat(profile).containsEntry("demo", true));

        List<Map<String, Object>> posts = getPage(viewer, "/api/posts/discover?size=20");
        assertThat(posts).isNotEmpty().allSatisfy(post -> assertThat(post).containsEntry("authorDemo", true));

        Map<String, Object> profile = getMap(viewer, "/api/profiles/by-username?username=CoachDemo_01");
        assertThat(profile).containsEntry("demo", true).containsEntry("following", 0);

        // A real account is never flagged.
        assertThat(getMap(viewer, "/api/profiles/by-username?username=DemoViewer")).containsEntry("demo", false);
    }

    @Test
    @Order(3)
    void demoAccounts_cannotSignIn() {
        assertThat(count("select count(*) from users where demo_account"
                        + " and (apple_subject is not null or google_subject is not null)"))
                .isZero();
        for (String identifier : List.of("CoachDemo_01", "demo-01@demo.gymio.invalid")) {
            ResponseEntity<String> response = restTemplate.postForEntity(
                    url("/api/auth/login"), new LoginRequest(identifier, "!no-password"), String.class);
            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        }
    }

    @Test
    @Order(4)
    void demoAccounts_actOnNoRealAccount_andAreFlaggedInTheFollowLists() {
        String real = registerAndGetToken("demo-real@example.com", "DemoReal");
        post(real, "/api/social/follows?username=GymIo_Force");

        for (String table : List.of("follows where follower_id", "session_kudos where user_id",
                "session_comments where author_id", "post_kudos where user_id", "post_comments where author_id",
                "post_reposts where user_id", "direct_messages where sender_id")) {
            assertThat(count("select count(*) from " + table + " in (select id from users where demo_account)"))
                    .as(table)
                    .isZero();
        }
        // The real account's counters only move by what it did itself.
        Map<String, Object> stats = getMap(real, "/api/social/me/stats");
        assertThat(stats).containsEntry("followers", 0).containsEntry("following", 1);
        assertThat(getList(real, "/api/social/following"))
                .singleElement()
                .satisfies(account -> assertThat(account)
                        .containsEntry("username", "GymIo_Force")
                        .containsEntry("demo", true));
    }

    @Test
    @Order(5)
    void removal_deletesEveryDemoAccountAndAllThatGoesWithIt() {
        jdbcTemplate.update("DELETE FROM users WHERE demo_account");

        assertThat(count("select count(*) from users where demo_account")).isZero();
        assertThat(count("select count(*) from posts")).isZero();
        assertThat(count("select count(*) from follows")).isZero();
        assertThat(count("select count(*) from users where display_name in ('DemoViewer', 'DemoReal')"))
                .isEqualTo(2);
    }

    private long count(String sql) {
        return jdbcTemplate.queryForObject(sql, Long.class);
    }

    private Map<String, Object> getMap(String token, String path) {
        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url(path), HttpMethod.GET, authorized(token, null), new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private List<Map<String, Object>> getList(String token, String path) {
        ResponseEntity<List<Map<String, Object>>> response = restTemplate.exchange(
                url(path), HttpMethod.GET, authorized(token, null), new ParameterizedTypeReference<>() {});
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> getPage(String token, String path) {
        return (List<Map<String, Object>>) getMap(token, path).get("content");
    }

    private void post(String token, String path) {
        ResponseEntity<String> response =
                restTemplate.exchange(url(path), HttpMethod.POST, authorized(token, Map.of()), String.class);
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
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
