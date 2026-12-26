package com.gymio.social;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.social.dto.FollowStateResponse;
import com.gymio.social.dto.FollowStatsResponse;
import com.gymio.social.dto.ProfileSummaryResponse;
import com.gymio.social.dto.PublicProfileResponse;
import com.gymio.social.dto.PublicProfileSettingsRequest;
import java.util.List;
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

/** Follows, requests and blocks (GYM-166): a private account shows nothing more until it accepts. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SocialControllerTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    private static final ParameterizedTypeReference<List<ProfileSummaryResponse>> PROFILES =
            new ParameterizedTypeReference<>() {};

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Test
    void followingAPublicAccount_isImmediate() {
        String owner = registerAndGetToken("adele@example.com", "Adele");
        String viewer = registerAndGetToken("basile@example.com", "Basile");
        updateSettings(owner, new PublicProfileSettingsRequest(true, true, false, false, false));

        assertThat(follow(viewer, "Adele").relation()).isEqualTo(ViewerRelation.FOLLOWING);

        assertThat(usernames(viewer, "/api/social/following")).containsExactly("Adele");
        assertThat(usernames(owner, "/api/social/followers")).containsExactly("Basile");
        assertThat(usernames(owner, "/api/social/follow-requests")).isEmpty();
    }

    @Test
    void privateAccount_showsNothingMoreUntilTheRequestIsAccepted() {
        String owner = registerAndGetToken("camille@example.com", "Camille");
        String viewer = registerAndGetToken("damien@example.com", "Damien");
        updateSettings(owner, new PublicProfileSettingsRequest(false, true, true, true, false));

        assertThat(follow(viewer, "Camille").relation()).isEqualTo(ViewerRelation.REQUESTED);
        PublicProfileResponse beforeAccept = profile(viewer, "Camille");
        assertThat(beforeAccept.contentVisible()).isFalse();
        assertThat(beforeAccept.relation()).isEqualTo(ViewerRelation.REQUESTED);
        assertThat(beforeAccept.completedSessions()).isNull();
        assertThat(beforeAccept.records()).isNull();
        assertThat(beforeAccept.musclesLast30Days()).isNull();
        assertThat(usernames(viewer, "/api/social/following")).isEmpty();

        assertThat(usernames(owner, "/api/social/follow-requests")).containsExactly("Damien");
        assertThat(post(owner, "/api/social/follow-requests/accept?username=Damien").getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);

        PublicProfileResponse afterAccept = profile(viewer, "Camille");
        assertThat(afterAccept.contentVisible()).isTrue();
        assertThat(afterAccept.relation()).isEqualTo(ViewerRelation.FOLLOWING);
        assertThat(afterAccept.completedSessions()).isEqualTo(0L);
        assertThat(afterAccept.records()).isEmpty();

        // Removing the follower locks the content again.
        assertThat(delete(owner, "/api/social/followers?username=Damien").getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        PublicProfileResponse afterRemoval = profile(viewer, "Camille");
        assertThat(afterRemoval.contentVisible()).isFalse();
        assertThat(afterRemoval.relation()).isEqualTo(ViewerRelation.NONE);
    }

    @Test
    void declinedRequest_isGone() {
        String owner = registerAndGetToken("elise@example.com", "Elise");
        String viewer = registerAndGetToken("fabien@example.com", "Fabien");
        // GYM-231: public by default, a request needs a private account.
        updateSettings(owner, new PublicProfileSettingsRequest(false, false, false, false, false));
        follow(viewer, "Elise");

        assertThat(post(owner, "/api/social/follow-requests/decline?username=Fabien").getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(usernames(owner, "/api/social/follow-requests")).isEmpty();
        assertThat(profile(viewer, "Elise").relation()).isEqualTo(ViewerRelation.NONE);
    }

    @Test
    void cancellingARequest_removesIt() {
        String owner = registerAndGetToken("gael@example.com", "Gael");
        String viewer = registerAndGetToken("hugo@example.com", "Hugo");
        updateSettings(owner, new PublicProfileSettingsRequest(false, false, false, false, false));
        follow(viewer, "Gael");

        assertThat(delete(viewer, "/api/social/follows?username=Gael").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(usernames(owner, "/api/social/follow-requests")).isEmpty();
    }

    @Test
    void goingPublic_acceptsPendingRequests() {
        String owner = registerAndGetToken("ines@example.com", "Ines");
        String viewer = registerAndGetToken("jules@example.com", "Jules");
        updateSettings(owner, new PublicProfileSettingsRequest(false, false, false, false, false));
        follow(viewer, "Ines");

        updateSettings(owner, new PublicProfileSettingsRequest(true, false, false, false, false));

        assertThat(usernames(owner, "/api/social/follow-requests")).isEmpty();
        assertThat(usernames(owner, "/api/social/followers")).containsExactly("Jules");
    }

    @Test
    void block_hidesTheBlockerAndRemovesFollowsBothWays() {
        String owner = registerAndGetToken("karim@example.com", "Karim");
        String viewer = registerAndGetToken("lucie@example.com", "Lucie");
        updateSettings(owner, new PublicProfileSettingsRequest(true, true, true, true, false));
        updateSettings(viewer, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(viewer, "Karim");
        follow(owner, "Lucie");

        assertThat(post(owner, "/api/social/blocks?username=Lucie").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(usernames(owner, "/api/social/followers")).isEmpty();
        assertThat(usernames(owner, "/api/social/following")).isEmpty();
        assertThat(usernames(owner, "/api/social/blocks")).containsExactly("Lucie");
        assertThat(get(viewer, "/api/profiles/by-username?username=Karim").getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(usernames(viewer, "/api/profiles/search?q=kar")).isEmpty();
        assertThat(post(viewer, "/api/social/follows?username=Karim").getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        assertThat(delete(owner, "/api/social/blocks?username=Lucie").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(profile(viewer, "Karim").relation()).isEqualTo(ViewerRelation.NONE);
    }

    @Test
    void followStats_countTheChangeOfTheLastSevenDays() {
        String owner = registerAndGetToken("nora@example.com", "Nora");
        String viewer = registerAndGetToken("oscar@example.com", "Oscar");
        String other = registerAndGetToken("paul@example.com", "Paul");
        // GYM-231: public by default, the request below needs a private account.
        updateSettings(owner, new PublicProfileSettingsRequest(false, false, false, false, false));

        FollowStatsResponse empty = stats(owner);
        assertThat(empty.followers()).isZero();
        assertThat(empty.followersChange()).isZero();
        assertThat(empty.changeWindowDays()).isEqualTo(7);

        // A request not accepted yet changes nothing.
        follow(viewer, "Nora");
        assertThat(stats(owner).followers()).isZero();
        assertThat(stats(owner).followersChange()).isZero();
        assertThat(stats(viewer).followingChange()).isZero();

        assertThat(post(owner, "/api/social/follow-requests/accept?username=Oscar").getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        updateSettings(owner, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(other, "Nora");

        FollowStatsResponse twoGained = stats(owner);
        assertThat(twoGained.followers()).isEqualTo(2);
        assertThat(twoGained.followersChange()).isEqualTo(2);
        assertThat(stats(viewer).following()).isEqualTo(1);
        assertThat(stats(viewer).followingChange()).isEqualTo(1);

        // Losing a follower counts as a loss; following back then leaving nets nothing.
        assertThat(delete(other, "/api/social/follows?username=Nora").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        FollowStatsResponse oneLost = stats(owner);
        assertThat(oneLost.followers()).isEqualTo(1);
        assertThat(oneLost.followersChange()).isEqualTo(1);
        assertThat(stats(other).following()).isZero();
        assertThat(stats(other).followingChange()).isZero();
    }

    @Test
    void followStats_countABlockAsALoss() {
        String owner = registerAndGetToken("quentin@example.com", "Quentin");
        String viewer = registerAndGetToken("rose@example.com", "Rose");
        updateSettings(owner, new PublicProfileSettingsRequest(true, false, false, false, false));
        follow(viewer, "Quentin");

        assertThat(post(owner, "/api/social/blocks?username=Rose").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(stats(owner).followers()).isZero();
        assertThat(stats(owner).followersChange()).isZero();
        assertThat(stats(viewer).followingChange()).isZero();
    }

    @Test
    void followingYourself_isRejected() {
        String token = registerAndGetToken("manon@example.com", "Manon");

        assertThat(post(token, "/api/social/follows?username=Manon").getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(profile(token, "Manon").relation()).isEqualTo(ViewerRelation.SELF);
    }

    @Test
    void socialRoutes_requireASignedInUser() {
        assertThat(restTemplate.getForEntity(url("/api/social/followers"), String.class).getStatusCode().value())
                .isIn(401, 403);
    }

    private FollowStateResponse follow(String token, String username) {
        ResponseEntity<FollowStateResponse> response = restTemplate.exchange(
                url("/api/social/follows?username=" + username), HttpMethod.POST, authorized(token), FollowStateResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private FollowStatsResponse stats(String token) {
        ResponseEntity<FollowStatsResponse> response = restTemplate.exchange(
                url("/api/social/me/stats"), HttpMethod.GET, authorized(token), FollowStatsResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private PublicProfileResponse profile(String token, String username) {
        ResponseEntity<PublicProfileResponse> response = restTemplate.exchange(
                url("/api/profiles/by-username?username=" + username),
                HttpMethod.GET,
                authorized(token),
                PublicProfileResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private List<String> usernames(String token, String path) {
        ResponseEntity<List<ProfileSummaryResponse>> response =
                restTemplate.exchange(url(path), HttpMethod.GET, authorized(token), PROFILES);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody().stream().map(ProfileSummaryResponse::username).toList();
    }

    private void updateSettings(String token, PublicProfileSettingsRequest request) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<String> response = restTemplate.exchange(
                url("/api/users/me/public-profile"), HttpMethod.PUT, new HttpEntity<>(request, headers), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private ResponseEntity<String> get(String token, String path) {
        return restTemplate.exchange(url(path), HttpMethod.GET, authorized(token), String.class);
    }

    private ResponseEntity<String> post(String token, String path) {
        return restTemplate.exchange(url(path), HttpMethod.POST, authorized(token), String.class);
    }

    private ResponseEntity<String> delete(String token, String path) {
        return restTemplate.exchange(url(path), HttpMethod.DELETE, authorized(token), String.class);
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

    private HttpEntity<Void> authorized(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return new HttpEntity<>(headers);
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }
}
