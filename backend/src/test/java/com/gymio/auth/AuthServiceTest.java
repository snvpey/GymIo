package com.gymio.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.auth.exception.InvalidCredentialsException;
import com.gymio.auth.security.JwtService;
import com.gymio.auth.verification.AccountVerificationService;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.privacy.ConsentTypes;
import com.gymio.privacy.PrivacyService;
import com.gymio.user.User;
import com.gymio.user.UserActivityService;
import com.gymio.user.UserRepository;
import com.gymio.user.UserService;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserService userService;

    @Mock
    private JwtService jwtService;

    @Mock
    private PrivacyService privacyService;

    @Mock
    private UserActivityService userActivityService;

    @Mock
    private AccountVerificationService accountVerificationService;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository, userService, passwordEncoder, jwtService, privacyService, userActivityService, accountVerificationService);
    }

    private static RegisterRequest registerRequest(String email, String displayName) {
        return new RegisterRequest(email, "password123", "Alice", "Wonderland", displayName, null, null, null, null, null, null, null);
    }

    private static RegisterRequest registerRequestWithBodyData(Boolean bodyDataConsent) {
        return new RegisterRequest(
                "alice@example.com",
                "password123",
                "Alice",
                "Wonderland",
                "alice_w",
                null,
                null,
                new BigDecimal("62"),
                new BigDecimal("168"),
                null,
                null,
                bodyDataConsent);
    }

    @Test
    void register_createsUserAndReturnsToken() {
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.empty());
        when(userRepository.existsByDisplayNameIgnoreCase("alice_w")).thenReturn(false);
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(jwtService.generateToken(any(User.class))).thenReturn("fake-token");
        when(jwtService.expirationSeconds()).thenReturn(3600L);

        AuthResponse response = authService.register(registerRequest(" Alice@Example.com ", "alice_w"));

        assertThat(response.accessToken()).isEqualTo("fake-token");
        assertThat(response.user().email()).isEqualTo("alice@example.com");
        assertThat(response.user().displayName()).isEqualTo("alice_w");
        assertThat(response.user().emailVerified()).isFalse();
        assertThat(response.user().profileComplete()).isTrue();
        verify(accountVerificationService).sendEmailVerification(any(User.class));
    }

    @Test
    void register_rejectsDuplicateEmail() {
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(new User()));

        assertThatThrownBy(() -> authService.register(registerRequest("alice@example.com", "alice_w")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode())
                        .isEqualTo("auth.email-already-used"));
    }

    @Test
    void register_rejectsDuplicateUsername() {
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.empty());
        when(userRepository.existsByDisplayNameIgnoreCase("alice_w")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(registerRequest("alice@example.com", "alice_w")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode())
                        .isEqualTo("auth.username-already-used"));
    }

    @Test
    void register_rejectsBodyDataWithoutConsent() {
        assertThatThrownBy(() -> authService.register(registerRequestWithBodyData(null)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode())
                        .isEqualTo(ConsentTypes.BODY_DATA_CONSENT_REQUIRED_ERROR));
        verify(userRepository, never()).saveAndFlush(any(User.class));
        verify(userService, never()).recordBodyMeasurement(any(), any());
    }

    @Test
    void register_rejectsBodyDataWhenConsentRefused() {
        assertThatThrownBy(() -> authService.register(registerRequestWithBodyData(false)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode())
                        .isEqualTo(ConsentTypes.BODY_DATA_CONSENT_REQUIRED_ERROR));
        verify(userRepository, never()).saveAndFlush(any(User.class));
    }

    @Test
    void register_withBodyDataAndConsent_grantsConsentBeforeRecordingMeasurement() {
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.empty());
        when(userRepository.existsByDisplayNameIgnoreCase("alice_w")).thenReturn(false);
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(jwtService.generateToken(any(User.class))).thenReturn("fake-token");
        when(jwtService.expirationSeconds()).thenReturn(3600L);

        authService.register(registerRequestWithBodyData(true));

        InOrder order = inOrder(privacyService, userService);
        order.verify(privacyService).updateConsent(any(), eq(ConsentTypes.BODY_DATA), eq(true));
        order.verify(userService).recordBodyMeasurement(any(), any());
    }

    @Test
    void login_succeedsWithCorrectPassword() {
        User user = new User();
        user.setEmail("alice@example.com");
        user.setPasswordHash(passwordEncoder.encode("password123"));
        user.setDisplayName("alice_w");

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(user));
        when(jwtService.generateToken(user)).thenReturn("fake-token");
        when(jwtService.expirationSeconds()).thenReturn(3600L);

        AuthResponse response = authService.login(new LoginRequest("alice@example.com", "password123"));

        assertThat(response.accessToken()).isEqualTo("fake-token");
        verify(userActivityService).recordActivity(user.getId());
    }

    @Test
    void login_succeedsWithUsername() {
        User user = new User();
        user.setEmail("alice@example.com");
        user.setPasswordHash(passwordEncoder.encode("password123"));
        user.setDisplayName("alice_w");

        when(userRepository.findByEmail("alice_w")).thenReturn(Optional.empty());
        when(userRepository.findByDisplayNameIgnoreCase("alice_w")).thenReturn(Optional.of(user));
        when(jwtService.generateToken(user)).thenReturn("fake-token");
        when(jwtService.expirationSeconds()).thenReturn(3600L);

        AuthResponse response = authService.login(new LoginRequest("alice_w", "password123"));

        assertThat(response.accessToken()).isEqualTo("fake-token");
    }

    @Test
    void login_rejectsWrongPassword() {
        User user = new User();
        user.setEmail("alice@example.com");
        user.setPasswordHash(passwordEncoder.encode("password123"));

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.login(new LoginRequest("alice@example.com", "wrong-password")))
                .isInstanceOf(InvalidCredentialsException.class);
        verifyNoInteractions(userActivityService);
    }

    @Test
    void login_rejectsUnknownIdentifier() {
        when(userRepository.findByEmail("ghost@example.com")).thenReturn(Optional.empty());
        when(userRepository.findByDisplayNameIgnoreCase("ghost@example.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.login(new LoginRequest("ghost@example.com", "password123")))
                .isInstanceOf(InvalidCredentialsException.class);
    }

    @Test
    void completeProfile_unlocksAnAccountCreatedBySocialSignIn() {
        UUID userId = UUID.randomUUID();
        User user = new User();
        user.setEmail("alice@example.com");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        UserSummaryResponse summary = authService.completeProfile(userId);

        assertThat(summary.profileComplete()).isTrue();
        assertThat(user.getProfileCompletedAt()).isNotNull();
    }

    @Test
    void completeProfile_keepsTheFirstDate() {
        UUID userId = UUID.randomUUID();
        Instant firstDate = Instant.parse("2026-12-01T10:00:00Z");
        User user = new User();
        user.setProfileCompletedAt(firstDate);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        authService.completeProfile(userId);

        assertThat(user.getProfileCompletedAt()).isEqualTo(firstDate);
    }
}
