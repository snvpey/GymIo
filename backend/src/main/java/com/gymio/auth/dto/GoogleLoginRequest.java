package com.gymio.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** idToken = the "credential" returned by Google Identity Services on the web. */
public record GoogleLoginRequest(@NotBlank @Size(max = 5000) String idToken) {}
