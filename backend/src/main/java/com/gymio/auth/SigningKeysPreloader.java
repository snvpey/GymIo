package com.gymio.auth;

import com.gymio.auth.apple.AppleIdTokenVerifier;
import com.gymio.auth.google.GoogleIdTokenVerifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * GYM-197. The free Render instance restarts after every sleep, with empty key caches: the first
 * Apple or Google sign-in used to fetch the provider's key set while the app waited. The keys are
 * now fetched as soon as the server is up. Off in tests (no outgoing call to Apple or Google).
 */
@Component
@ConditionalOnProperty(name = "gymio.auth.preload-signing-keys", havingValue = "true", matchIfMissing = true)
public class SigningKeysPreloader {

    private final AppleIdTokenVerifier appleVerifier;
    private final GoogleIdTokenVerifier googleVerifier;

    public SigningKeysPreloader(AppleIdTokenVerifier appleVerifier, GoogleIdTokenVerifier googleVerifier) {
        this.appleVerifier = appleVerifier;
        this.googleVerifier = googleVerifier;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void preload() {
        appleVerifier.preloadKeys();
        googleVerifier.preloadKeys();
    }
}
