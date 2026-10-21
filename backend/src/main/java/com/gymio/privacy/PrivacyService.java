package com.gymio.privacy;

import com.gymio.auth.exception.InvalidCredentialsException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.privacy.dto.ConsentResponse;
import com.gymio.privacy.dto.DataExportResponse;
import com.gymio.privacy.dto.PolicyVersionResponse;
import com.gymio.session.WorkoutSessionService;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.user.UserService;
import com.gymio.workout.WorkoutService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PrivacyService {

    private final ConsentRepository consentRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final WorkoutService workoutService;
    private final WorkoutSessionService workoutSessionService;
    private final PasswordEncoder passwordEncoder;
    private final LegalProperties legalProperties;

    public PrivacyService(
            ConsentRepository consentRepository,
            UserRepository userRepository,
            UserService userService,
            WorkoutService workoutService,
            WorkoutSessionService workoutSessionService,
            PasswordEncoder passwordEncoder,
            LegalProperties legalProperties) {
        this.consentRepository = consentRepository;
        this.userRepository = userRepository;
        this.userService = userService;
        this.workoutService = workoutService;
        this.workoutSessionService = workoutSessionService;
        this.passwordEncoder = passwordEncoder;
        this.legalProperties = legalProperties;
    }

    public PolicyVersionResponse getCurrentPolicyVersion() {
        return new PolicyVersionResponse(legalProperties.currentPolicyVersion());
    }

    @Transactional(readOnly = true)
    public List<ConsentResponse> getConsents(UUID userId) {
        return consentRepository.findByUserId(userId).stream().map(ConsentResponse::from).toList();
    }

    @Transactional
    public ConsentResponse updateConsent(UUID userId, String consentType, boolean granted) {
        Consent consent = consentRepository
                .findByUserIdAndConsentType(userId, consentType)
                .orElseGet(() -> {
                    Consent created = new Consent();
                    created.setUser(requireUser(userId));
                    created.setConsentType(consentType);
                    return created;
                });

        boolean wasGranted = consent.isGranted();
        String currentVersion = legalProperties.currentPolicyVersion();
        boolean acceptsNewVersion = wasGranted && granted && !currentVersion.equals(consent.getPolicyVersion());
        consent.setGranted(granted);
        Instant now = Instant.now();
        if (granted && (!wasGranted || acceptsNewVersion)) {
            consent.setGrantedAt(now);
        } else if (!granted && wasGranted) {
            consent.setRevokedAt(now);
        }
        // KAN-105: proof of which terms/policy version was accepted. Only set on grant: a
        // revocation keeps the version that had been accepted, so the history stays provable.
        if (granted) {
            consent.setPolicyVersion(currentVersion);
        }

        return ConsentResponse.from(consentRepository.save(consent));
    }

    @Transactional(readOnly = true)
    public DataExportResponse exportData(UUID userId) {
        return new DataExportResponse(
                userService.getProfile(userId),
                userService.getBodyMeasurementHistory(userId, Pageable.unpaged()).getContent(),
                workoutService.list(userId, Pageable.unpaged()).getContent(),
                workoutSessionService.list(userId, Pageable.unpaged()).getContent(),
                getConsents(userId),
                Instant.now());
    }

    @Transactional
    public void deleteAccount(UUID userId, String rawPassword) {
        User user = requireUser(userId);
        if (!passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
            throw new InvalidCredentialsException();
        }
        userRepository.delete(user);
    }

    private User requireUser(UUID userId) {
        return userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
