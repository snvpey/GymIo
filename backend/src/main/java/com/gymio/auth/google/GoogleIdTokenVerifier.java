package com.gymio.auth.google;

import java.util.Optional;

/** Checks a Google ID token (signature, issuer, audience, expiry). Empty when it is not valid. */
public interface GoogleIdTokenVerifier {

    Optional<GoogleIdentity> verify(String idToken);
}
