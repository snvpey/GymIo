package com.gymio.auth.verification;

import java.time.Duration;

/** What a token sent by e-mail allows, and how long it stays valid. */
public enum AccountTokenPurpose {
    EMAIL_VERIFICATION(Duration.ofHours(48)),
    PASSWORD_RESET(Duration.ofHours(1));

    private final Duration validity;

    AccountTokenPurpose(Duration validity) {
        this.validity = validity;
    }

    public Duration validity() {
        return validity;
    }
}
