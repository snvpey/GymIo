package com.gymio.auth.google;

/** What GymIo keeps from a verified Google ID token. */
public record GoogleIdentity(String subject, String email, boolean emailVerified, String givenName, String familyName) {}
