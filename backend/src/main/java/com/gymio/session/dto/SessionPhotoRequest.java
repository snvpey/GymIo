package com.gymio.session.dto;

import jakarta.validation.constraints.Size;

/** GYM-208: the uploaded photo's URL (as returned by /media/uploads), or null to remove it. */
public record SessionPhotoRequest(@Size(max = 512) String photoUrl) {}
