package com.gymio.user;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.media.MediaStorageService;
import com.gymio.media.MediaUrls;
import com.gymio.privacy.ConsentRepository;
import com.gymio.privacy.ConsentTypes;
import com.gymio.user.dto.BodyMeasurementRequest;
import com.gymio.user.dto.BodyMeasurementResponse;
import com.gymio.user.dto.SessionGoalsRequest;
import com.gymio.user.dto.SessionGoalsResponse;
import com.gymio.user.dto.UpdateAvatarRequest;
import com.gymio.user.dto.UpdateProfileRequest;
import com.gymio.user.dto.UserProfileResponse;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class UserService {

    /** Photo formats accepted for an avatar (GYM-125): no gif or video. */
    static final Set<String> AVATAR_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp", "heic", "heif");
    /** The app crops and compresses the photo first, so a real avatar stays far below this. */
    static final long AVATAR_MAX_BYTES = 5L * 1024 * 1024;
    /** GYM-218: same limit as the users.bio column (057). */
    static final int BIO_MAX_LENGTH = 160;
    static final int BIO_MAX_LINES = 4;
    /** Generated avatar drawn by the app: variant number, then the seed (display name, no control chars). */
    static final String GENERATED_AVATAR_PREFIX = "gymio-avatar:";
    private static final Pattern GENERATED_AVATAR = Pattern.compile("^gymio-avatar:\\d{1,6}:[^\\p{Cntrl}]{1,120}$");

    private final UserRepository userRepository;
    private final BodyMeasurementRepository bodyMeasurementRepository;
    private final CalculatedLevelService calculatedLevelService;
    private final ConsentRepository consentRepository;
    private final MediaStorageService mediaStorageService;

    public UserService(
            UserRepository userRepository,
            BodyMeasurementRepository bodyMeasurementRepository,
            CalculatedLevelService calculatedLevelService,
            ConsentRepository consentRepository,
            MediaStorageService mediaStorageService) {
        this.userRepository = userRepository;
        this.bodyMeasurementRepository = bodyMeasurementRepository;
        this.calculatedLevelService = calculatedLevelService;
        this.consentRepository = consentRepository;
        this.mediaStorageService = mediaStorageService;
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
        // Persist the canonical unsigned reference, never the signed URL the client echoes back (KAN-107).
        String canonical = MediaUrls.canonicalize(request.avatarUrl());
        if (canonical != null) {
            requireValidAvatar(canonical);
        }
        String previous = user.getAvatarUrl();
        user.setAvatarUrl(canonical);
        // The old photo is not referenced anywhere else: drop the file once the change is saved.
        if (previous != null && !previous.equals(canonical)) {
            deleteAvatarFileAfterCommit(previous);
        }
        return toProfileResponse(user);
    }

    /**
     * Account deletion (user request or inactive account purge): the avatar file goes with the
     * account (GYM-125, RGPD). Called while the user row still exists.
     */
    @Transactional
    public void deleteAvatarFileOf(UUID userId) {
        userRepository.findById(userId).map(User::getAvatarUrl).ifPresent(this::deleteAvatarFileAfterCommit);
    }

    /**
     * An avatar is either a photo uploaded to GymIo (photo format, reasonable size) or a face the
     * app generates on the device from a seed, stored as {@code gymio-avatar:<variant>:<seed>}
     * (avatar picker). The generated form is plain text: no file, nothing fetched from outside.
     */
    private void requireValidAvatar(String canonicalUrl) {
        if (canonicalUrl.startsWith(GENERATED_AVATAR_PREFIX)) {
            if (!GENERATED_AVATAR.matcher(canonicalUrl).matches()) {
                throw new BusinessRuleException("user.avatar-invalid", "Malformed generated avatar");
            }
            return;
        }
        String filename = MediaUrls.localFilename(canonicalUrl)
                .orElseThrow(() -> new BusinessRuleException("user.avatar-invalid", "The avatar must be a photo uploaded to GymIo"));
        String extension = filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        if (!AVATAR_EXTENSIONS.contains(extension)) {
            throw new BusinessRuleException("user.avatar-unsupported-type", "Unsupported avatar format: " + extension);
        }
        Optional<MediaStorageService.StoredMediaInfo> stored = mediaStorageService.describe(filename);
        if (stored.isEmpty()) {
            throw new BusinessRuleException("user.avatar-invalid", "The avatar file does not exist");
        }
        if (stored.get().sizeBytes() > AVATAR_MAX_BYTES) {
            throw new BusinessRuleException("user.avatar-too-large", "The avatar is larger than 5 MB");
        }
    }

    private void deleteAvatarFileAfterCommit(String avatarUrl) {
        MediaUrls.localFilename(avatarUrl).ifPresent(filename -> {
            Runnable delete = () -> mediaStorageService.delete(filename);
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        delete.run();
                    }
                });
            } else {
                delete.run();
            }
        });
    }

    @Transactional
    public BodyMeasurementResponse recordBodyMeasurement(UUID userId, BodyMeasurementRequest request) {
        if (request.weightKg() == null
                && request.heightCm() == null
                && request.armCircumferenceCm() == null
                && request.waistCircumferenceCm() == null) {
            throw new BusinessRuleException("body-measurement.empty", "At least one measurement value is required");
        }
        // KAN-106: body data is health data (GDPR art. 9), only stored with explicit BODY_DATA consent.
        // Reads stay open so measurements recorded before this rule remain visible.
        if (!consentRepository.existsByUserIdAndConsentTypeAndGrantedTrue(userId, ConsentTypes.BODY_DATA)) {
            throw new BusinessRuleException(
                    ConsentTypes.BODY_DATA_CONSENT_REQUIRED_ERROR, "Body data consent (BODY_DATA) is required");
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

    /**
     * Deletes every body measurement of the user. Called explicitly by the client when the user
     * chooses to erase their data after revoking BODY_DATA (never done silently on revocation).
     */
    @Transactional
    public int deleteAllBodyMeasurements(UUID userId) {
        return bodyMeasurementRepository.deleteAllByUserId(userId);
    }

    @Transactional(readOnly = true)
    public Page<BodyMeasurementResponse> getBodyMeasurementHistory(UUID userId, Pageable pageable) {
        return bodyMeasurementRepository
                .findByUserIdOrderByMeasuredAtDesc(userId, pageable)
                .map(BodyMeasurementResponse::from);
    }

    /** Session goals of the user (GYM-212). */
    @Transactional(readOnly = true)
    public SessionGoalsResponse getSessionGoals(UUID userId) {
        return toGoalsResponse(requireUser(userId));
    }

    /** Replaces the three session goals; a null goal is removed (GYM-212). */
    @Transactional
    public SessionGoalsResponse updateSessionGoals(UUID userId, SessionGoalsRequest request) {
        User user = requireUser(userId);
        user.setSessionGoals(request.sessionsPerWeek(), request.sessionsPerMonth(), request.sessionsPerYear());
        return toGoalsResponse(user);
    }

    private static SessionGoalsResponse toGoalsResponse(User user) {
        return new SessionGoalsResponse(
                user.getGoalSessionsPerWeek(), user.getGoalSessionsPerMonth(), user.getGoalSessionsPerYear());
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
                // KAN-39 : calculé à la volée depuis l'historique, jamais lu depuis la colonne
                // calculated_level (non alimentée) ni depuis une saisie utilisateur.
                calculatedLevelService.calculate(user.getId()),
                latest != null ? latest.getWeightKg() : null,
                latest != null ? latest.getHeightCm() : null,
                user.getAvatarUrl(),
                user.getBio());
    }

    /**
     * Bio of the profile (GYM-218): trimmed, at most {@link #BIO_MAX_LENGTH} characters and
     * {@link #BIO_MAX_LINES} lines, blank removes it.
     */
    @Transactional
    public UserProfileResponse updateBio(UUID userId, String bio) {
        User user = requireUser(userId);
        String trimmed = bio == null ? "" : bio.strip();
        if (trimmed.length() > BIO_MAX_LENGTH) {
            throw new BusinessRuleException("user.bio-too-long", "The bio is longer than " + BIO_MAX_LENGTH + " characters");
        }
        if (trimmed.lines().count() > BIO_MAX_LINES) {
            throw new BusinessRuleException("user.bio-too-many-lines", "The bio has more than " + BIO_MAX_LINES + " lines");
        }
        user.setBio(trimmed.isEmpty() ? null : trimmed);
        return toProfileResponse(user);
    }
}
