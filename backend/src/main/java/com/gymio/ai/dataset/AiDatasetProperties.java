package com.gymio.ai.dataset;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuration of the separated AI training dataset (Besoin section 44).
 *
 * @param enabled master switch, off by default
 * @param pseudonymizationSecret HMAC key used to derive {@code contributor_key}; collection is
 *     refused while it is blank, even when {@code enabled} is true
 */
@ConfigurationProperties(prefix = "gymio.ai-dataset")
public record AiDatasetProperties(boolean enabled, String pseudonymizationSecret) {

    public boolean hasSecret() {
        return pseudonymizationSecret != null && !pseudonymizationSecret.isBlank();
    }

    public boolean collectionActive() {
        return enabled && hasSecret();
    }
}
