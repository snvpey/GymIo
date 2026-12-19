package com.gymio.social.dto;

import jakarta.validation.constraints.NotNull;

public record SessionSharingRequest(@NotNull Boolean shared) {}
