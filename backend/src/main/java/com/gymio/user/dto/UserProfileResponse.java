package com.gymio.user.dto;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.Sex;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record UserProfileResponse(
        UUID id,
        String email,
        String displayName,
        String firstName,
        String lastName,
        LocalDate birthDate,
        Sex sex,
        ExperienceLevel declaredLevel,
        ExperienceLevel calculatedLevel,
        BigDecimal latestWeightKg,
        BigDecimal latestHeightCm,
        String avatarUrl) {}
