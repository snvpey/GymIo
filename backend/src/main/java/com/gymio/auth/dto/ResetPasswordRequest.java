package com.gymio.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Same password rules as {@link RegisterRequest}. */
public record ResetPasswordRequest(
        @NotBlank @Size(max = 200) String token, @NotBlank @Size(min = 8, max = 100) String newPassword) {}
