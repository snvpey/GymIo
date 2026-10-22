package com.gymio.media;

import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Time-limited signed URLs for user media (KAN-107, option B, see ARCHITECTURE.md section
 * "Médias utilisateur").
 *
 * <p>A signed URL is {@code /api/media/files/<filename>?exp=<epochSeconds>&sig=<hmac>} where
 * {@code hmac = HMAC-SHA256(secret, "gymio-media-v1:" + filename + ":" + exp)}, base64url without
 * padding. The backend only hands out signed URLs inside DTOs returned to the media's owner, so a
 * user who is not the owner never gets a valid URL, and a bare or tampered URL is refused.
 *
 * <p>The expiry is bucketed: {@code exp} is the end of the current {@code window} plus {@code ttl}.
 * The same media therefore keeps the exact same URL for a whole window (one day by default), which
 * keeps the device's image cache (keyed by URL) warm and preserves offline display: a URL already
 * cached on the device keeps rendering offline even after it expires, it is only refused by the
 * server once the device asks for it again.
 */
@Component
public class MediaUrlSigner {

    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final String DOMAIN = "gymio-media-v1:";

    private final byte[] secret;
    private final Duration ttl;
    private final Duration window;
    private final Clock clock;

    @Autowired
    public MediaUrlSigner(
            @Value("${gymio.media.signing-secret}") String secret,
            @Value("${gymio.media.url-ttl:7d}") Duration ttl,
            @Value("${gymio.media.url-window:1d}") Duration window) {
        this(secret, ttl, window, Clock.systemUTC());
    }

    public MediaUrlSigner(String secret, Duration ttl, Duration window, Clock clock) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("gymio.media.signing-secret must be set");
        }
        if (ttl.isNegative() || ttl.isZero() || window.isNegative() || window.isZero()) {
            throw new IllegalStateException("gymio.media.url-ttl and gymio.media.url-window must be positive");
        }
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.ttl = ttl;
        this.window = window;
        this.clock = clock;
    }

    /**
     * URL to hand to the client for a stored media reference: local media gets a fresh signed relative
     * URL, external (catalogue) URLs and null are returned unchanged.
     */
    public String toClientUrl(String storedUrl) {
        if (storedUrl == null) {
            return null;
        }
        return MediaUrls.localFilename(storedUrl).map(this::signedPath).orElse(storedUrl);
    }

    String signedPath(String filename) {
        long now = clock.instant().getEpochSecond();
        long windowSeconds = window.toSeconds();
        long exp = (Math.floorDiv(now, windowSeconds) + 1) * windowSeconds + ttl.toSeconds();
        return MediaUrls.FILES_PATH + filename + "?exp=" + exp + "&sig=" + signature(filename, exp);
    }

    /** True only if {@code sig} is the signature of this filename and expiry and it has not expired. */
    public boolean isValid(String filename, String expParam, String sig) {
        if (!MediaUrls.isValidFilename(filename) || expParam == null || sig == null || sig.isBlank()) {
            return false;
        }
        long exp;
        try {
            exp = Long.parseLong(expParam);
        } catch (NumberFormatException e) {
            return false;
        }
        if (clock.instant().getEpochSecond() > exp) {
            return false;
        }
        byte[] expected = signature(filename, exp).getBytes(StandardCharsets.US_ASCII);
        byte[] actual = sig.getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, actual);
    }

    private String signature(String filename, long exp) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(secret, HMAC_ALGORITHM));
            byte[] raw = mac.doFinal((DOMAIN + filename + ":" + exp).getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException("Could not sign media URL", e);
        }
    }
}
