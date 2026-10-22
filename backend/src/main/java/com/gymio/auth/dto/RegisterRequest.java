package com.gymio.auth.dto;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.Sex;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * sex/birthDate/weightKg/heightCm/declaredLevel/phoneNumber are optional — never force them (Besoin.txt section 7).
 * bodyDataConsent must be true when weightKg or heightCm is sent (explicit BODY_DATA consent, KAN-106).
 */
public record RegisterRequest(
        @NotBlank @Email String email,
        @NotBlank @Size(min = 8, max = 100) String password,
        @NotBlank @Size(max = 100) String firstName,
        @NotBlank @Size(max = 100) String lastName,
        @NotBlank @Size(max = 100) String displayName,
        Sex sex,
        @Past LocalDate birthDate,
        @Positive BigDecimal weightKg,
        @Positive BigDecimal heightCm,
        ExperienceLevel declaredLevel,
        @Size(max = 30) String phoneNumber,
        Boolean bodyDataConsent) {}
