package com.gymio.privacy;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.auth.exception.InvalidCredentialsException;
import com.gymio.session.WorkoutSessionService;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.user.UserService;
import com.gymio.workout.WorkoutService;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import com.gymio.constraint.PhysicalConstraintService;
import org.springframework.security.crypto.password.PasswordEncoder;

/** KAN-77: privacy decisions are broadcast so separated stores (AI dataset) can purge. */
@ExtendWith(MockitoExtension.class)
class PrivacyServiceEventsTest {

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

    private PrivacyService service;

    @BeforeEach
    void setUp() {
        service = new PrivacyService(
                consentRepository,
                userRepository,
                userService,
                workoutService,
                workoutSessionService,
                passwordEncoder,
                physicalConstraintService,
                eventPublisher,
                new LegalProperties("test-policy-version"));
    }

    @Test
    void revokingGrantedConsent_publishesConsentRevokedEvent() {
        UUID userId = UUID.randomUUID();
        Consent consent = consent("AI_TRAINING", true);
        when(consentRepository.findByUserIdAndConsentType(userId, "AI_TRAINING")).thenReturn(Optional.of(consent));
        when(consentRepository.save(consent)).thenReturn(consent);

        service.updateConsent(userId, "AI_TRAINING", false);

        verify(eventPublisher).publishEvent(new ConsentRevokedEvent(userId, "AI_TRAINING"));
    }

    @Test
    void grantingConsent_publishesNothing() {
        UUID userId = UUID.randomUUID();
        Consent consent = consent("AI_TRAINING", false);
        when(consentRepository.findByUserIdAndConsentType(userId, "AI_TRAINING")).thenReturn(Optional.of(consent));
        when(consentRepository.save(consent)).thenReturn(consent);

        service.updateConsent(userId, "AI_TRAINING", true);

        verify(eventPublisher, never()).publishEvent(any(Object.class));
    }

    @Test
    void revokingAlreadyRevokedConsent_publishesNothing() {
        UUID userId = UUID.randomUUID();
        Consent consent = consent("AI_TRAINING", false);
        when(consentRepository.findByUserIdAndConsentType(userId, "AI_TRAINING")).thenReturn(Optional.of(consent));
        when(consentRepository.save(consent)).thenReturn(consent);

        service.updateConsent(userId, "AI_TRAINING", false);

        verify(eventPublisher, never()).publishEvent(any(Object.class));
    }

    @Test
    void deleteAccount_publishesDeletionEventBeforeDeletingUser() {
        UUID userId = UUID.randomUUID();
        User user = new User();
        user.setPasswordHash("hash");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("secret", "hash")).thenReturn(true);

        service.deleteAccount(userId, "secret");

        InOrder order = inOrder(eventPublisher, userRepository);
        order.verify(eventPublisher).publishEvent(new AccountDeletionEvent(userId));
        order.verify(userRepository).delete(user);
    }

    @Test
    void deleteAccount_wrongPassword_publishesNothing() {
        UUID userId = UUID.randomUUID();
        User user = new User();
        user.setPasswordHash("hash");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrong", "hash")).thenReturn(false);

        assertThatThrownBy(() -> service.deleteAccount(userId, "wrong")).isInstanceOf(InvalidCredentialsException.class);

        verify(eventPublisher, never()).publishEvent(any(Object.class));
    }

    private static Consent consent(String type, boolean granted) {
        Consent consent = new Consent();
        consent.setConsentType(type);
        consent.setGranted(granted);
        return consent;
    }
}
