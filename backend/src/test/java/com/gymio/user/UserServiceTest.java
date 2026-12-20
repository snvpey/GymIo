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
import com.gymio.media.MediaStorageService;
import com.gymio.media.MediaUrls;
import com.gymio.privacy.ConsentRepository;
import com.gymio.privacy.ConsentTypes;
import com.gymio.user.dto.BodyMeasurementRequest;
import com.gymio.user.dto.UpdateAvatarRequest;
import com.gymio.user.dto.UpdateProfileRequest;
import com.gymio.user.dto.UserProfileResponse;
import java.math.BigDecimal;
import java.time.Instant;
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

    @Mock
    private MediaStorageService mediaStorageService;

    private UserService userService;
    private User user;

    @BeforeEach
    void setUp() {
        userService = new UserService(
                userRepository, bodyMeasurementRepository, calculatedLevelService, consentRepository, mediaStorageService);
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
    void updateProfile_keepsTheExplicitNotSpecifiedAnswer() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        when(bodyMeasurementRepository.findFirstByUserIdOrderByMeasuredAtDesc(any())).thenReturn(Optional.empty());

        UserProfileResponse response = userService.updateProfile(
                user.getId(), new UpdateProfileRequest("Alice B.", null, null, null, Sex.NOT_SPECIFIED, null));

        assertThat(response.sex()).isEqualTo(Sex.NOT_SPECIFIED);
    }

    @Test
    void updateBio_trimsAndStores_blankRemovesIt() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        when(bodyMeasurementRepository.findFirstByUserIdOrderByMeasuredAtDesc(any())).thenReturn(Optional.empty());

        assertThat(userService.updateBio(user.getId(), "  Push, pull, jambes.  ").bio()).isEqualTo("Push, pull, jambes.");
        assertThat(user.getBio()).isEqualTo("Push, pull, jambes.");
        assertThat(userService.updateBio(user.getId(), "   ").bio()).isNull();
        assertThat(userService.updateBio(user.getId(), null).bio()).isNull();
    }

    @Test
    void updateBio_rejectsTooLongOrTooManyLines() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.updateBio(user.getId(), "a".repeat(161)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo("user.bio-too-long"));
        assertThatThrownBy(() -> userService.updateBio(user.getId(), "1\n2\n3\n4\n5"))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo("user.bio-too-many-lines"));
        assertThat(user.getBio()).isNull();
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

    // GYM-125: avatar rules.

    private static final String PHOTO = "11111111-2222-3333-4444-555555555555.jpg";
    private static final String OLD_PHOTO = "99999999-2222-3333-4444-555555555555.png";

    private void storedFile(String filename, long sizeBytes) {
        when(mediaStorageService.describe(filename))
                .thenReturn(Optional.of(new MediaStorageService.StoredMediaInfo("image/jpeg", sizeBytes, Instant.now())));
    }

    private static String errorCodeOf(Throwable ex) {
        return ((BusinessRuleException) ex).getErrorCode();
    }

    @Test
    void updateAvatar_storesTheUploadedPhoto_andDeletesThePreviousFile() {
        user.setAvatarUrl(MediaUrls.FILES_PATH + OLD_PHOTO);
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        when(bodyMeasurementRepository.findFirstByUserIdOrderByMeasuredAtDesc(any())).thenReturn(Optional.empty());
        storedFile(PHOTO, 300_000);

        userService.updateAvatar(user.getId(), new UpdateAvatarRequest(MediaUrls.FILES_PATH + PHOTO + "?exp=1&sig=abc"));

        assertThat(user.getAvatarUrl()).isEqualTo(MediaUrls.FILES_PATH + PHOTO);
        verify(mediaStorageService).delete(OLD_PHOTO);
    }

    @Test
    void updateAvatar_null_removesThePhotoAndItsFile() {
        user.setAvatarUrl(MediaUrls.FILES_PATH + OLD_PHOTO);
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        when(bodyMeasurementRepository.findFirstByUserIdOrderByMeasuredAtDesc(any())).thenReturn(Optional.empty());

        userService.updateAvatar(user.getId(), new UpdateAvatarRequest(null));

        assertThat(user.getAvatarUrl()).isNull();
        verify(mediaStorageService).delete(OLD_PHOTO);
    }

    @Test
    void updateAvatar_rejectsAnExternalUrl() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.updateAvatar(user.getId(), new UpdateAvatarRequest("https://tracker.example/pixel.png")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(errorCodeOf(ex)).isEqualTo("user.avatar-invalid"));
        assertThat(user.getAvatarUrl()).isNull();
    }

    @Test
    void updateAvatar_acceptsAGeneratedAvatar_andDeletesThePreviousFile() {
        user.setAvatarUrl(MediaUrls.FILES_PATH + OLD_PHOTO);
        when(userRepository.findById(any())).thenReturn(Optional.of(user));

        userService.updateAvatar(user.getId(), new UpdateAvatarRequest("gymio-avatar:42:Alex Martin"));

        assertThat(user.getAvatarUrl()).isEqualTo("gymio-avatar:42:Alex Martin");
        verify(mediaStorageService).delete(OLD_PHOTO);
    }

    @Test
    void updateAvatar_rejectsAMalformedGeneratedAvatar() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.updateAvatar(user.getId(), new UpdateAvatarRequest("gymio-avatar:abc:")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(errorCodeOf(ex)).isEqualTo("user.avatar-invalid"));
        assertThat(user.getAvatarUrl()).isNull();
    }

    @Test
    void updateAvatar_rejectsAVideo() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.updateAvatar(
                        user.getId(), new UpdateAvatarRequest(MediaUrls.FILES_PATH + "11111111-2222-3333-4444-555555555555.mp4")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(errorCodeOf(ex)).isEqualTo("user.avatar-unsupported-type"));
    }

    @Test
    void updateAvatar_rejectsAPhotoOver5Mb() {
        when(userRepository.findById(any())).thenReturn(Optional.of(user));
        storedFile(PHOTO, UserService.AVATAR_MAX_BYTES + 1);

        assertThatThrownBy(() -> userService.updateAvatar(user.getId(), new UpdateAvatarRequest(MediaUrls.FILES_PATH + PHOTO)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(errorCodeOf(ex)).isEqualTo("user.avatar-too-large"));
        verify(mediaStorageService, never()).delete(any());
    }

    @Test
    void deleteAvatarFileOf_removesTheFileOfADeletedAccount() {
        user.setAvatarUrl(MediaUrls.FILES_PATH + OLD_PHOTO);
        when(userRepository.findById(any())).thenReturn(Optional.of(user));

        userService.deleteAvatarFileOf(user.getId());

        verify(mediaStorageService).delete(OLD_PHOTO);
    }
}
