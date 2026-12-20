package com.gymio.user.dto;

import jakarta.validation.constraints.Size;

/** GYM-218: the bio of the profile, null or blank to remove it. Checked again by the service. */
public record UpdateBioRequest(@Size(max = 400) String bio) {}
