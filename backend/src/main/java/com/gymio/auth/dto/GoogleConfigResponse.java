package com.gymio.auth.dto;

/** clientId is null when Google sign-in is not configured: the app then hides the button. */
public record GoogleConfigResponse(String clientId) {}
