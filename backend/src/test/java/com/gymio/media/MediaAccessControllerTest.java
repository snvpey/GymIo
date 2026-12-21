package com.gymio.media;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.common.enums.MeasurementProfile;
import com.gymio.common.enums.MuscleRole;
import com.gymio.exercise.dto.CreateExerciseRequest;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.exercise.dto.MuscleTargetRequest;
import com.gymio.media.dto.MediaUploadResponse;
import com.gymio.user.dto.UpdateAvatarRequest;
import com.gymio.user.dto.UserProfileResponse;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ByteArrayResource;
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
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** KAN-107: user media is only readable through a signed, unexpired URL handed to its owner. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class MediaAccessControllerTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) throws Exception {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        Path storage = Files.createTempDirectory("gymio-media-test");
        registry.add("gymio.media.storage-path", storage::toString);
    }

    private static final byte[] PNG_BYTES = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Value("${gymio.media.signing-secret}")
    private String signingSecret;

    @Test
    void upload_returnsSignedUrl_thatServesTheFile() {
        String tokenA = registerAndGetToken("media-a1@example.com", "MediaA1");

        String signedUrl = upload(tokenA);

        assertThat(signedUrl).matches("/api/media/files/[0-9a-f-]{36}\\.png\\?exp=\\d+&sig=[A-Za-z0-9_-]+");
        ResponseEntity<byte[]> served = restTemplate.exchange(uri(signedUrl), HttpMethod.GET, HttpEntity.EMPTY, byte[].class);
        assertThat(served.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(served.getBody()).isEqualTo(PNG_BYTES);
        assertThat(served.getHeaders().getCacheControl()).startsWith("private");
    }

    @Test
    void jpegAndHeicUploads_areServedBackThroughTheirSignedUrl() {
        // GYM-225: a camera photo (JPEG) and a library photo kept as HEIC both go through.
        String token = registerAndGetToken("media-a6@example.com", "MediaA6");
        byte[] jpeg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F', 0, (byte) 0xFF, (byte) 0xD9};
        byte[] heic = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'h', 'e', 'i', 'c', 0, 0, 0, 0};

        for (Object[] file : new Object[][] {{"IMG_0001.jpg", jpeg}, {"IMG_0002.HEIC", heic}}) {
            String signedUrl = upload(token, (String) file[0], (byte[]) file[1]);
            String extension = ((String) file[0]).substring(((String) file[0]).lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT);
            assertThat(signedUrl).matches("/api/media/files/[0-9a-f-]{36}\\." + extension + "\\?exp=\\d+&sig=[A-Za-z0-9_-]+");

            ResponseEntity<byte[]> served = restTemplate.exchange(uri(signedUrl), HttpMethod.GET, HttpEntity.EMPTY, byte[].class);
            assertThat(served.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(served.getBody()).isEqualTo((byte[]) file[1]);
        }
    }

    @Test
    void anonymousCallWithoutSignature_isRefused() {
        String tokenA = registerAndGetToken("media-a2@example.com", "MediaA2");
        String bare = stripQuery(upload(tokenA));

        ResponseEntity<byte[]> anonymous = restTemplate.exchange(uri(bare), HttpMethod.GET, HttpEntity.EMPTY, byte[].class);
        assertThat(anonymous.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // A valid JWT does not replace the signature either: the signature is the only credential.
        ResponseEntity<byte[]> withJwt = restTemplate.exchange(uri(bare), HttpMethod.GET, authorized(tokenA), byte[].class);
        assertThat(withJwt.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void tamperedOrExpiredUrl_isRefused() {
        String tokenA = registerAndGetToken("media-a3@example.com", "MediaA3");
        String signed = upload(tokenA);
        String filename = MediaUrls.localFilename(signed).orElseThrow();

        String tampered = signed.replaceFirst("exp=(\\d+)", "exp=9999999999");
        assertThat(restTemplate.exchange(uri(tampered), HttpMethod.GET, HttpEntity.EMPTY, byte[].class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);

        // Signed with the real secret, but 30 days ago: expired.
        MediaUrlSigner pastSigner = new MediaUrlSigner(
                signingSecret,
                Duration.ofDays(7),
                Duration.ofDays(1),
                Clock.fixed(Instant.now().minus(Duration.ofDays(30)), ZoneOffset.UTC));
        String expired = pastSigner.toClientUrl(MediaUrls.FILES_PATH + filename);
        assertThat(restTemplate.exchange(uri(expired), HttpMethod.GET, HttpEntity.EMPTY, byte[].class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void avatar_isStoredUnsigned_signedForOwner_andNeverExposedToAnotherUser() {
        String tokenA = registerAndGetToken("media-a4@example.com", "MediaA4");
        String tokenB = registerAndGetToken("media-b4@example.com", "MediaB4");
        // The frontend sends back the absolute URL it resolved from the upload response.
        String absoluteSigned = "http://10.0.2.2:8080" + upload(tokenA);
        String filename = MediaUrls.localFilename(absoluteSigned).orElseThrow();

        ResponseEntity<UserProfileResponse> updated = restTemplate.exchange(
                url("/api/users/me/avatar"),
                HttpMethod.PUT,
                authorized(tokenA, new UpdateAvatarRequest(absoluteSigned)),
                UserProfileResponse.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);

        String stored = jdbcTemplate.queryForObject(
                "SELECT avatar_url FROM users WHERE email = ?", String.class, "media-a4@example.com");
        assertThat(stored).isEqualTo(MediaUrls.FILES_PATH + filename);

        UserProfileResponse ownerProfile = restTemplate
                .exchange(url("/api/users/me"), HttpMethod.GET, authorized(tokenA), UserProfileResponse.class)
                .getBody();
        assertThat(ownerProfile.avatarUrl()).startsWith(MediaUrls.FILES_PATH + filename + "?exp=");
        assertThat(restTemplate
                        .exchange(uri(ownerProfile.avatarUrl()), HttpMethod.GET, HttpEntity.EMPTY, byte[].class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.OK);

        // B never receives A's media URL, and cannot read the file without A's signature.
        UserProfileResponse otherProfile = restTemplate
                .exchange(url("/api/users/me"), HttpMethod.GET, authorized(tokenB), UserProfileResponse.class)
                .getBody();
        assertThat(otherProfile.avatarUrl()).isNull();
        assertThat(restTemplate
                        .exchange(uri(MediaUrls.FILES_PATH + filename), HttpMethod.GET, authorized(tokenB), byte[].class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void customExerciseMedia_signedForOwner_hiddenFromOtherUser_catalogueUrlsUntouched() {
        String tokenA = registerAndGetToken("media-a5@example.com", "MediaA5");
        String tokenB = registerAndGetToken("media-b5@example.com", "MediaB5");
        String photo = upload(tokenA);
        String externalVideo = "https://example.com/catalogue/demo.gif";

        CreateExerciseRequest request = new CreateExerciseRequest(
                "Exercice media",
                null,
                "PUSH",
                null,
                Set.of(MeasurementProfile.WEIGHTED_REPS),
                List.of(new MuscleTargetRequest("CHEST", MuscleRole.PRIMARY)),
                photo,
                externalVideo);
        ExerciseDetailResponse created = restTemplate
                .exchange(url("/api/exercises"), HttpMethod.POST, authorized(tokenA, request), ExerciseDetailResponse.class)
                .getBody();

        assertThat(created.photoUrl()).startsWith(stripQuery(photo) + "?exp=");
        assertThat(created.videoUrl()).isEqualTo(externalVideo);
        String storedPhoto = jdbcTemplate.queryForObject(
                "SELECT photo_url FROM exercises WHERE id = ?", String.class, created.id());
        assertThat(storedPhoto).isEqualTo(stripQuery(photo));

        ResponseEntity<String> otherUserView = restTemplate.exchange(
                url("/api/exercises/" + created.id()), HttpMethod.GET, authorized(tokenB), String.class);
        assertThat(otherUserView.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    private String upload(String token) {
        return upload(token, "photo.png", PNG_BYTES);
    }

    private String upload(String token, String filename, byte[] content) {
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", new ByteArrayResource(content) {
            @Override
            public String getFilename() {
                return filename;
            }
        });
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        ResponseEntity<MediaUploadResponse> response = restTemplate.exchange(
                url("/api/media/uploads"), HttpMethod.POST, new HttpEntity<>(body, headers), MediaUploadResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody().url();
    }

    private static String stripQuery(String url) {
        int q = url.indexOf('?');
        return q < 0 ? url : url.substring(0, q);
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

    private URI uri(String path) {
        return URI.create(url(path));
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }
}
