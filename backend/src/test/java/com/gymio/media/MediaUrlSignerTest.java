package com.gymio.media;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.web.util.UriComponents;
import org.springframework.web.util.UriComponentsBuilder;

class MediaUrlSignerTest {

    private static final String SECRET = "unit-test-media-secret";
    private static final String FILE = "3f2b8c1e-9a4d-4c7e-8b21-5d6f7a8b9c0d.jpg";
    private static final Instant NOW = Instant.parse("2026-10-19T21:30:00Z");

    private static MediaUrlSigner signerAt(Instant instant) {
        return new MediaUrlSigner(SECRET, Duration.ofDays(7), Duration.ofDays(1), Clock.fixed(instant, ZoneOffset.UTC));
    }

    @Test
    void toClientUrl_signsLocalMedia_andValidatesBack() {
        MediaUrlSigner signer = signerAt(NOW);

        String url = signer.toClientUrl("/api/media/files/" + FILE);

        assertThat(url).startsWith("/api/media/files/" + FILE + "?exp=");
        UriComponents parts = UriComponentsBuilder.fromUriString(url).build();
        assertThat(signer.isValid(FILE, parts.getQueryParams().getFirst("exp"), parts.getQueryParams().getFirst("sig")))
                .isTrue();
    }

    @Test
    void toClientUrl_leavesExternalCatalogueUrlsAndNullUntouched() {
        MediaUrlSigner signer = signerAt(NOW);
        String external = "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/gifs/0001.gif";

        assertThat(signer.toClientUrl(external)).isEqualTo(external);
        assertThat(signer.toClientUrl(null)).isNull();
    }

    @Test
    void toClientUrl_signsLegacyAbsoluteUrls() {
        String url = signerAt(NOW).toClientUrl("http://192.168.1.20:8080/api/media/files/" + FILE);

        assertThat(url).startsWith("/api/media/files/" + FILE + "?exp=");
    }

    @Test
    void sameUrlForTheWholeWindow_soDeviceImageCacheStaysWarm() {
        Instant startOfDay = Instant.parse("2026-10-19T00:00:01Z");
        Instant endOfDay = Instant.parse("2026-10-19T23:59:59Z");

        assertThat(signerAt(startOfDay).toClientUrl("/api/media/files/" + FILE))
                .isEqualTo(signerAt(endOfDay).toClientUrl("/api/media/files/" + FILE));
    }

    @Test
    void isValid_rejectsExpiredUrl() {
        String url = signerAt(NOW).toClientUrl("/api/media/files/" + FILE);
        UriComponents parts = UriComponentsBuilder.fromUriString(url).build();

        MediaUrlSigner later = signerAt(NOW.plus(Duration.ofDays(9)));

        assertThat(later.isValid(FILE, parts.getQueryParams().getFirst("exp"), parts.getQueryParams().getFirst("sig")))
                .isFalse();
    }

    @Test
    void isValid_rejectsTamperedOrMissingParameters() {
        MediaUrlSigner signer = signerAt(NOW);
        UriComponents parts = UriComponentsBuilder.fromUriString(signer.toClientUrl("/api/media/files/" + FILE))
                .build();
        String exp = parts.getQueryParams().getFirst("exp");
        String sig = parts.getQueryParams().getFirst("sig");

        assertThat(signer.isValid(FILE, null, null)).isFalse();
        assertThat(signer.isValid(FILE, exp, null)).isFalse();
        assertThat(signer.isValid(FILE, "not-a-number", sig)).isFalse();
        // Pushing the expiry further invalidates the signature.
        assertThat(signer.isValid(FILE, String.valueOf(Long.parseLong(exp) + 86400), sig)).isFalse();
        // A signature is bound to its file.
        assertThat(signer.isValid("00000000-0000-0000-0000-000000000000.jpg", exp, sig)).isFalse();
        // Path traversal or arbitrary names never validate.
        assertThat(signer.isValid("../secret.txt", exp, sig)).isFalse();
    }

    @Test
    void isValid_rejectsSignatureFromAnotherSecret() {
        MediaUrlSigner other =
                new MediaUrlSigner("another-secret", Duration.ofDays(7), Duration.ofDays(1), Clock.fixed(NOW, ZoneOffset.UTC));
        UriComponents parts = UriComponentsBuilder.fromUriString(other.toClientUrl("/api/media/files/" + FILE))
                .build();

        assertThat(signerAt(NOW)
                        .isValid(FILE, parts.getQueryParams().getFirst("exp"), parts.getQueryParams().getFirst("sig")))
                .isFalse();
    }

    @Test
    void canonicalize_stripsOriginAndSignature_keepsExternalUrls() {
        assertThat(MediaUrls.canonicalize("http://10.0.2.2:8080/api/media/files/" + FILE + "?exp=1&sig=abc"))
                .isEqualTo("/api/media/files/" + FILE);
        assertThat(MediaUrls.canonicalize("/api/media/files/" + FILE)).isEqualTo("/api/media/files/" + FILE);
        assertThat(MediaUrls.canonicalize("https://cdn.example.com/x.gif")).isEqualTo("https://cdn.example.com/x.gif");
        assertThat(MediaUrls.canonicalize(null)).isNull();
        assertThat(MediaUrls.canonicalize("  ")).isNull();
    }
}
