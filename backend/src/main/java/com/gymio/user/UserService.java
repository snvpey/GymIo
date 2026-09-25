package com.gymio.user;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.user.dto.BodyMeasurementRequest;
import com.gymio.user.dto.BodyMeasurementResponse;
import com.gymio.user.dto.UpdateAvatarRequest;
import com.gymio.user.dto.UpdateProfileRequest;
import com.gymio.user.dto.UpdateUserPreferenceRequest;
import com.gymio.user.dto.UserPreferenceResponse;
import com.gymio.user.dto.UserProfileResponse;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final BodyMeasurementRepository bodyMeasurementRepository;
    private final UserPreferenceRepository userPreferenceRepository;

    public UserService(
            UserRepository userRepository,
            BodyMeasurementRepository bodyMeasurementRepository,
            UserPreferenceRepository userPreferenceRepository) {
        this.userRepository = userRepository;
        this.bodyMeasurementRepository = bodyMeasurementRepository;
        this.userPreferenceRepository = userPreferenceRepository;
    }

    @Transactional
    public UserPreferenceResponse getPreferences(UUID userId) {
        return new UserPreferenceResponse(requirePreferences(userId).isBetaFeaturesEnabled());
    }

    @Transactional
    public UserPreferenceResponse updatePreferences(UUID userId, UpdateUserPreferenceRequest request) {
        UserPreference preference = requirePreferences(userId);
        preference.setBetaFeaturesEnabled(request.betaFeaturesEnabled());
        return new UserPreferenceResponse(userPreferenceRepository.save(preference).isBetaFeaturesEnabled());
    }

    private UserPreference requirePreferences(UUID userId) {
        return userPreferenceRepository.findByUserId(userId).orElseGet(() -> {
            UserPreference created = new UserPreference();
            created.setUser(requireUser(userId));
            return userPreferenceRepository.save(created);
        });
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getProfile(UUID userId) {
        return toProfileResponse(requireUser(userId));
    }

    @Transactional
    public UserProfileResponse updateProfile(UUID userId, UpdateProfileRequest request) {
        User user = requireUser(userId);
        user.setDisplayName(request.displayName());
        user.setFirstName(request.firstName());
        user.setLastName(request.lastName());
        user.setBirthDate(request.birthDate());
        user.setSex(request.sex());
        user.setDeclaredLevel(request.declaredLevel());
        return toProfileResponse(user);
    }

    @Transactional
    public UserProfileResponse updateAvatar(UUID userId, UpdateAvatarRequest request) {
        User user = requireUser(userId);
        user.setAvatarUrl(request.avatarUrl());
        return toProfileResponse(user);
    }

    @Transactional
    public BodyMeasurementResponse recordBodyMeasurement(UUID userId, BodyMeasurementRequest request) {
        if (request.weightKg() == null
                && request.heightCm() == null
                && request.armCircumferenceCm() == null
                && request.waistCircumferenceCm() == null) {
            throw new BusinessRuleException("body-measurement.empty", "At least one measurement value is required");
        }

        User user = requireUser(userId);

        BodyMeasurement measurement = new BodyMeasurement();
        measurement.setUser(user);
        measurement.setMeasuredAt(request.measuredAt() != null ? request.measuredAt() : Instant.now());
        measurement.setWeightKg(request.weightKg());
        measurement.setHeightCm(request.heightCm());
        measurement.setArmCircumferenceCm(request.armCircumferenceCm());
        measurement.setWaistCircumferenceCm(request.waistCircumferenceCm());

        return BodyMeasurementResponse.from(bodyMeasurementRepository.save(measurement));
    }

    @Transactional(readOnly = true)
    public Page<BodyMeasurementResponse> getBodyMeasurementHistory(UUID userId, Pageable pageable) {
        return bodyMeasurementRepository
                .findByUserIdOrderByMeasuredAtDesc(userId, pageable)
                .map(BodyMeasurementResponse::from);
    }

    private User requireUser(UUID userId) {
        return userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private UserProfileResponse toProfileResponse(User user) {
        BodyMeasurement latest = bodyMeasurementRepository
                .findFirstByUserIdOrderByMeasuredAtDesc(user.getId())
                .orElse(null);

        return new UserProfileResponse(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                user.getFirstName(),
                user.getLastName(),
                user.getBirthDate(),
                user.getSex(),
                user.getDeclaredLevel(),
                user.getCalculatedLevel(),
                latest != null ? latest.getWeightKg() : null,
                latest != null ? latest.getHeightCm() : null,
                user.getAvatarUrl());
    }
}
