package com.gymio.auth.apple;

/**
 * What GymIo keeps from a verified Apple ID token. email can be null after the first sign-in, and
 * can be a private relay address (xxx@privaterelay.appleid.com) when the user hid their e-mail.
 */
public record AppleIdentity(String subject, String email, boolean emailVerified) {}
