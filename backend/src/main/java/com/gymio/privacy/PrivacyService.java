package com.gymio.privacy;

import com.gymio.auth.exception.InvalidCredentialsException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.constraint.PhysicalConstraintService;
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
import org.springframework.context.ApplicationEventPublisher;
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
    private final PhysicalConstraintService physicalConstraintService;
    private final ApplicationEventPublisher eventPublisher;
    private final LegalProperties legalProperties;

    public PrivacyService(
            ConsentRepository consentRepository,
            UserRepository userRepository,
            UserService userService,
            WorkoutService workoutService,
            WorkoutSessionService workoutSessionService,
            PasswordEncoder passwordEncoder,
            PhysicalConstraintService physicalConstraintService,
            ApplicationEventPublisher eventPublisher,
            LegalProperties legalProperties) {
        this.consentRepository = consentRepository;
        this.userRepository = userRepository;
        this.userService = userService;
        this.workoutService = workoutService;
        this.workoutSessionService = workoutSessionService;
        this.passwordEncoder = passwordEncoder;
        this.physicalConstraintService = physicalConstraintService;
        this.eventPublisher = eventPublisher;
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

        ConsentResponse response = ConsentResponse.from(consentRepository.save(consent));
        if (!granted && PhysicalConstraintService.CONSENT_TYPE.equals(consentType)) {
            // KAN-76: physical constraints are only kept while their consent is granted. The app
            // warns before the toggle is switched off, so this is never a silent deletion.
            physicalConstraintService.deleteAll(userId);
        }
        if (!granted && wasGranted) {
            // Synchronous listeners (e.g. AI training dataset purge, KAN-77) run in this transaction.
            eventPublisher.publishEvent(new ConsentRevokedEvent(userId, consentType));
        }
        return response;
    }

    @Transactional(readOnly = true)
    public DataExportResponse exportData(UUID userId) {
        return new DataExportResponse(
                userService.getProfile(userId),
                userService.getBodyMeasurementHistory(userId, Pageable.unpaged()).getContent(),
                physicalConstraintService.storedBodyAreas(userId),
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
        // Stores without a cascading FK to users (AI training dataset, KAN-77) purge themselves here.
        eventPublisher.publishEvent(new AccountDeletionEvent(userId));
        userRepository.delete(user);
    }

    private User requireUser(UUID userId) {
        return userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
