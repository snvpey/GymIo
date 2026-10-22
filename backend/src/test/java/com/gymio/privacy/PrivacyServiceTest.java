package com.gymio.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.gymio.privacy.dto.ConsentResponse;
import com.gymio.session.WorkoutSessionService;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.user.UserService;
import com.gymio.workout.WorkoutService;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import com.gymio.constraint.PhysicalConstraintService;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class PrivacyServiceTest {

    private static final String TERMS = "TERMS_AND_CONDITIONS";
    private static final String CURRENT_VERSION = "2026-10-draft-1";

    @Mock
    private ConsentRepository consentRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserService userService;

    @Mock
    private WorkoutService workoutService;

    @Mock
    private WorkoutSessionService workoutSessionService;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private PhysicalConstraintService physicalConstraintService;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    private final UUID userId = UUID.randomUUID();

    private PrivacyService serviceWithVersion(String version) {
        return new PrivacyService(
                consentRepository,
                userRepository,
                userService,
                workoutService,
                workoutSessionService,
                passwordEncoder,
                physicalConstraintService,
                eventPublisher,
                new LegalProperties(version));
    }

    private void stubSaveReturnsArgument() {
        when(consentRepository.save(any(Consent.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void updateConsent_grant_recordsCurrentPolicyVersionFromConfig() {
        stubSaveReturnsArgument();
        when(consentRepository.findByUserIdAndConsentType(userId, TERMS)).thenReturn(Optional.empty());
        when(userRepository.findById(userId)).thenReturn(Optional.of(new User()));

        ConsentResponse response = serviceWithVersion(CURRENT_VERSION).updateConsent(userId, TERMS, true);

        assertThat(response.granted()).isTrue();
        assertThat(response.policyVersion()).isEqualTo(CURRENT_VERSION);
        assertThat(response.grantedAt()).isNotNull();
    }

    @Test
    void updateConsent_revoke_keepsPreviouslyAcceptedVersion() {
        Consent existing = grantedConsent("2026-09-old", Instant.parse("2026-09-01T10:00:00Z"));
        stubSaveReturnsArgument();
        when(consentRepository.findByUserIdAndConsentType(userId, TERMS)).thenReturn(Optional.of(existing));

        ConsentResponse response = serviceWithVersion(CURRENT_VERSION).updateConsent(userId, TERMS, false);

        assertThat(response.granted()).isFalse();
        assertThat(response.revokedAt()).isNotNull();
        assertThat(response.policyVersion()).isEqualTo("2026-09-old");
    }

    @Test
    void updateConsent_reacceptAfterVersionChange_updatesVersionAndGrantDate() {
        Instant oldGrant = Instant.parse("2026-09-01T10:00:00Z");
        Consent existing = grantedConsent("2026-09-old", oldGrant);
        stubSaveReturnsArgument();
        when(consentRepository.findByUserIdAndConsentType(userId, TERMS)).thenReturn(Optional.of(existing));

        ConsentResponse response = serviceWithVersion(CURRENT_VERSION).updateConsent(userId, TERMS, true);

        assertThat(response.policyVersion()).isEqualTo(CURRENT_VERSION);
        assertThat(response.grantedAt()).isAfter(oldGrant);
    }

    @Test
    void updateConsent_legacyGrantWithoutVersion_isStampedOnReaccept() {
        Consent existing = grantedConsent(null, Instant.parse("2026-09-01T10:00:00Z"));
        stubSaveReturnsArgument();
        when(consentRepository.findByUserIdAndConsentType(userId, TERMS)).thenReturn(Optional.of(existing));

        ConsentResponse response = serviceWithVersion(CURRENT_VERSION).updateConsent(userId, TERMS, true);

        assertThat(response.policyVersion()).isEqualTo(CURRENT_VERSION);
    }

    @Test
    void updateConsent_sameVersionGrantedTwice_keepsOriginalGrantDate() {
        Instant originalGrant = Instant.parse("2026-10-20T10:00:00Z");
        Consent existing = grantedConsent(CURRENT_VERSION, originalGrant);
        stubSaveReturnsArgument();
        when(consentRepository.findByUserIdAndConsentType(userId, TERMS)).thenReturn(Optional.of(existing));

        ConsentResponse response = serviceWithVersion(CURRENT_VERSION).updateConsent(userId, TERMS, true);

        assertThat(response.grantedAt()).isEqualTo(originalGrant);
        assertThat(response.policyVersion()).isEqualTo(CURRENT_VERSION);
    }

    @Test
    void getCurrentPolicyVersion_readsConfiguredValue() {
        assertThat(serviceWithVersion("2027-01-final").getCurrentPolicyVersion().currentPolicyVersion())
                .isEqualTo("2027-01-final");
    }

    @Test
    void legalProperties_rejectsBlankVersion() {
        assertThatThrownBy(() -> new LegalProperties(" ")).isInstanceOf(IllegalStateException.class);
    }

    private Consent grantedConsent(String version, Instant grantedAt) {
        Consent consent = new Consent();
        consent.setConsentType(TERMS);
        consent.setGranted(true);
        consent.setGrantedAt(grantedAt);
        consent.setPolicyVersion(version);
        return consent;
    }
}
