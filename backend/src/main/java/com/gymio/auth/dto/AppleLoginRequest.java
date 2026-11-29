package com.gymio.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * From expo-apple-authentication: identityToken, authorizationCode, and the name Apple gives only
 * on the first authorization (null afterwards).
 */
public record AppleLoginRequest(
        @NotBlank @Size(max = 5000) String idToken,
        @Size(max = 2000) String authorizationCode,
        @Size(max = 100) String firstName,
        @Size(max = 100) String lastName) {}
