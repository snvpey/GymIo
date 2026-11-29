package com.gymio.auth.apple;

import java.util.Optional;

/** Calls Apple's token endpoints. Both methods are best effort and never throw. */
public interface AppleTokenClient {

    /** Exchanges the one-time authorization code from the app for a refresh token. */
    Optional<String> exchangeCodeForRefreshToken(String authorizationCode);

    /** Revokes a refresh token. Returns false when Apple refused it or could not be reached. */
    boolean revokeRefreshToken(String refreshToken);
}
