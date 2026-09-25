package com.gymio.user.dto;

import jakarta.validation.constraints.Size;

/** {@code avatarUrl} is null to clear the avatar (revert to the default placeholder). */
public record UpdateAvatarRequest(@Size(max = 2000) String avatarUrl) {}
