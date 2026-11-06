package com.gymio.auth.google;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * KAN-30. clientId = OAuth "Web application" client id from the Google Cloud console. Empty
 * means Google sign-in is off: the endpoint refuses and the app hides the button.
 */
@ConfigurationProperties(prefix = "gymio.auth.google")
public record GoogleAuthProperties(String clientId) {

    public GoogleAuthProperties {
        clientId = clientId == null ? "" : clientId.trim();
    }

    public boolean enabled() {
        return !clientId.isEmpty();
    }
}
