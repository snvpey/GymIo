package com.gymio.auth.dto;

import jakarta.validation.constraints.NotBlank;

/** identifier accepts either the account email or the pseudo (displayName). */
public record LoginRequest(@NotBlank String identifier, @NotBlank String password) {}
