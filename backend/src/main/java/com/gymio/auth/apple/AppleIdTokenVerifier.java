package com.gymio.auth.apple;

import java.util.Optional;

/** Checks an Apple ID token (signature, issuer, audience, expiry). Empty when it is not valid. */
public interface AppleIdTokenVerifier {

    Optional<AppleIdentity> verify(String idToken);

    /** Fetches Apple's public keys ahead of the first sign-in. Best effort, never throws. */
    default void preloadKeys() {}
}
