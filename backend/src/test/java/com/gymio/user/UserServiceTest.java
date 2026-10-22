package com.gymio.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.Sex;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.privacy.ConsentRepository;
import com.gymio.privacy.ConsentTypes;
import com.gymio.user.dto.BodyMeasurementRequest;
import com.gymio.user.dto.UpdateProfileRequest;
import com.gymio.user.dto.UserProfileResponse;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private BodyMeasurementRepository bodyMeasurementRepository;

    @Mock
    private CalculatedLevelService calculatedLevelService;

    @Mock
    private ConsentRepository consentRepository;

    private UserService userService;
    private User user;

    @BeforeEach
    void setUp() {
        userService = new UserService(userRepository, bodyMeasurementRepository, calculatedLevelService, consentRepository);
        user = new User();
        user.setEmail("alice@example.com");
        user.setDisplayName("Alice");
    }

    @Test
    void updateProfile_acceptsOptionalFieldsAsNull() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        when(bodyMeasurementRepository.findFirstByUserIdOrderByMeasuredAtDesc(any())).thenReturn(Optional.empty());

        UserProfileResponse response = userService.updateProfile(
                user.getId(), new UpdateProfileRequest("Alice B.", null, null, null, null, null));

        assertThat(response.displayName()).isEqualTo("Alice B.");
        assertThat(response.birthDate()).isNull();
        assertThat(response.sex()).isNull();
        assertThat(response.declaredLevel()).isNull();
    }

    @Test
    void updateProfile_appliesProvidedFields() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        when(bodyMeasurementRepository.findFirstByUserIdOrderByMeasuredAtDesc(any())).thenReturn(Optional.empty());

        UserProfileResponse response = userService.updateProfile(
                user.getId(),
                new UpdateProfileRequest(
                        "Alice B.", null, null, LocalDate.of(1995, 5, 20), Sex.FEMALE, ExperienceLevel.INTERMEDIATE));

        assertThat(response.birthDate()).isEqualTo(LocalDate.of(1995, 5, 20));
        assertThat(response.sex()).isEqualTo(Sex.FEMALE);
        assertThat(response.declaredLevel()).isEqualTo(ExperienceLevel.INTERMEDIATE);
    }

    @Test
    void recordBodyMeasurement_rejectsEmptyMeasurement() {
        assertThatThrownBy(() -> userService.recordBodyMeasurement(
                        user.getId(), new BodyMeasurementRequest(null, null, null, null, null)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode())
                        .isEqualTo("body-measurement.empty"));
    }

    @Test
    void recordBodyMeasurement_savesWhenAtLeastOneFieldPresent() {
        when(consentRepository.existsByUserIdAndConsentTypeAndGrantedTrue(any(), eq(ConsentTypes.BODY_DATA)))
                .thenReturn(true);
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        when(bodyMeasurementRepository.save(any(BodyMeasurement.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = userService.recordBodyMeasurement(
                user.getId(), new BodyMeasurementRequest(new BigDecimal("80.5"), null, null, null, null));

        assertThat(response.weightKg()).isEqualTo(new BigDecimal("80.5"));
    }

    @Test
    void recordBodyMeasurement_rejectedWithoutBodyDataConsent() {
        when(consentRepository.existsByUserIdAndConsentTypeAndGrantedTrue(any(), eq(ConsentTypes.BODY_DATA)))
                .thenReturn(false);

        assertThatThrownBy(() -> userService.recordBodyMeasurement(
                        user.getId(), new BodyMeasurementRequest(new BigDecimal("80.5"), new BigDecimal("180"), null, null, null)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode())
                        .isEqualTo(ConsentTypes.BODY_DATA_CONSENT_REQUIRED_ERROR));
        verify(bodyMeasurementRepository, never()).save(any(BodyMeasurement.class));
    }

    @Test
    void deleteAllBodyMeasurements_deletesOnlyForTheGivenUser() {
        java.util.UUID userId = java.util.UUID.randomUUID();
        when(bodyMeasurementRepository.deleteAllByUserId(userId)).thenReturn(3);

        assertThat(userService.deleteAllBodyMeasurements(userId)).isEqualTo(3);
        verify(bodyMeasurementRepository).deleteAllByUserId(userId);
    }

    @Test
    void getProfile_hasNullLatestMeasurementsWhenNoneRecorded() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        when(bodyMeasurementRepository.findFirstByUserIdOrderByMeasuredAtDesc(any())).thenReturn(Optional.empty());

        UserProfileResponse response = userService.getProfile(user.getId());

        assertThat(response.latestWeightKg()).isNull();
        assertThat(response.latestHeightCm()).isNull();
    }

    @Test
    void getProfile_exposesCalculatedLevelWithoutTouchingDeclaredLevel() {
        user.setDeclaredLevel(ExperienceLevel.BEGINNER);
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        when(bodyMeasurementRepository.findFirstByUserIdOrderByMeasuredAtDesc(any())).thenReturn(Optional.empty());
        when(calculatedLevelService.calculate(any())).thenReturn(ExperienceLevel.ADVANCED);

        UserProfileResponse response = userService.getProfile(user.getId());

        assertThat(response.calculatedLevel()).isEqualTo(ExperienceLevel.ADVANCED);
        assertThat(response.declaredLevel()).isEqualTo(ExperienceLevel.BEGINNER);
        assertThat(user.getDeclaredLevel()).isEqualTo(ExperienceLevel.BEGINNER);
    }
}
