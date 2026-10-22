package com.gymio.privacy;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Legal texts configuration (KAN-105). {@code currentPolicyVersion} identifies the version of the
 * terms of use / privacy policy currently in force (see docs/legal/README.md). It is stored on each
 * consent when it is granted, so the app can prove which version was accepted and ask again after
 * a significant change: bump the value and every user sees the terms screen again.
 */
@ConfigurationProperties(prefix = "gymio.legal")
public record LegalProperties(String currentPolicyVersion) {

    public LegalProperties {
        if (currentPolicyVersion == null || currentPolicyVersion.isBlank()) {
            throw new IllegalStateException("gymio.legal.current-policy-version must be set");
        }
    }
}
