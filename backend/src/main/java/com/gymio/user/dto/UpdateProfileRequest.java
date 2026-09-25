package com.gymio.user.dto;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.Sex;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** Besoin.txt section 7: birthDate/sex/declaredLevel are optional — the user must never be forced to fill them. */
public record UpdateProfileRequest(
        @NotBlank @Size(max = 100) String displayName,
        @Size(max = 100) String firstName,
        @Size(max = 100) String lastName,
        @Past LocalDate birthDate,
        Sex sex,
        ExperienceLevel declaredLevel) {}
