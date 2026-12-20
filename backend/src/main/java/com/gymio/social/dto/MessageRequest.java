package com.gymio.social.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** GYM-203: 1 to 1000 characters, checked again by the service. */
public record MessageRequest(@NotBlank @Size(max = 1000) String body) {}
