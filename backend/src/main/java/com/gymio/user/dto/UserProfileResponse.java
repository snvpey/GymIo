package com.gymio.user.dto;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.Sex;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import java.util.function.UnaryOperator;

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
        String avatarUrl,
        /** GYM-218: short public text of the profile, null when not written. */
        String bio) {

    /** Copy with {@code avatarUrl} mapped, used to sign the avatar URL (KAN-107). */
    public UserProfileResponse withAvatarUrl(UnaryOperator<String> mapper) {
        return new UserProfileResponse(
                id, email, displayName, firstName, lastName, birthDate, sex, declaredLevel, calculatedLevel,
                latestWeightKg, latestHeightCm, mapper.apply(avatarUrl), bio);
    }
}
