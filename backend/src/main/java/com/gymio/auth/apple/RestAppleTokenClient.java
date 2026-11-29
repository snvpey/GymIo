package com.gymio.auth.apple;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

/** Apple's /auth/token and /auth/revoke endpoints, called with a fresh client secret each time. */
public class RestAppleTokenClient implements AppleTokenClient {

    static final String TOKEN_URL = "https://appleid.apple.com/auth/token";
    static final String REVOKE_URL = "https://appleid.apple.com/auth/revoke";

    private static final Logger log = LoggerFactory.getLogger(RestAppleTokenClient.class);

    private final AppleAuthProperties properties;
    private final RestClient restClient;

    public RestAppleTokenClient(AppleAuthProperties properties, RestClient restClient) {
        this.properties = properties;
        this.restClient = restClient;
    }

    @Override
    public Optional<String> exchangeCodeForRefreshToken(String authorizationCode) {
        if (!properties.revocationConfigured() || authorizationCode == null || authorizationCode.isBlank()) {
            return Optional.empty();
        }
        try {
            MultiValueMap<String, String> form = baseForm();
            form.add("code", authorizationCode.trim());
            form.add("grant_type", "authorization_code");
            Map<?, ?> body = restClient
                    .post()
                    .uri(TOKEN_URL)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(Map.class);
            Object refreshToken = body == null ? null : body.get("refresh_token");
            return refreshToken instanceof String token && !token.isBlank() ? Optional.of(token) : Optional.empty();
        } catch (RuntimeException e) {
            // Sign-in still works without it; only the revocation on deletion is skipped.
            log.warn("Apple authorization code exchange failed: {}", e.getMessage());
            return Optional.empty();
        }
    }

    @Override
    public boolean revokeRefreshToken(String refreshToken) {
        if (!properties.revocationConfigured() || refreshToken == null || refreshToken.isBlank()) {
            return false;
        }
        try {
            MultiValueMap<String, String> form = baseForm();
            form.add("token", refreshToken);
            form.add("token_type_hint", "refresh_token");
            restClient
                    .post()
                    .uri(REVOKE_URL)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .toBodilessEntity();
            return true;
        } catch (RuntimeException e) {
            log.warn("Apple token revocation failed: {}", e.getMessage());
            return false;
        }
    }

    private MultiValueMap<String, String> baseForm() {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("client_id", properties.bundleId());
        form.add("client_secret", AppleClientSecret.create(properties, Instant.now()));
        return form;
    }
}
