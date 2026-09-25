package com.gymio.auth.security;

import java.util.UUID;

/** Principal stored in the Spring Security context for a JWT-authenticated request. */
public record AuthenticatedUser(UUID id, String email) {}
