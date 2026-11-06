package com.gymio.auth.google;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.security.JwtService;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.user.User;
import com.gymio.user.UserActivityService;
import com.gymio.user.UserRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class GoogleAuthServiceTest {

    private static final GoogleIdentity VERIFIED =
            new GoogleIdentity("sub-1", "Alexis@Example.com", true, "Alexis", "Hummel");

    @Mock
    private GoogleIdTokenVerifier verifier;

    @Mock
    private UserRepository userRepository;

    @Mock
    private JwtService jwtService;

    @Mock
    private UserActivityService userActivityService;

    private GoogleAuthService service;

    @BeforeEach
    void setUp() {
        service = new GoogleAuthService(
                new GoogleAuthProperties("client-id"),
                verifier,
                userRepository,
                new BCryptPasswordEncoder(4),
                jwtService,
                userActivityService);
        Mockito.lenient().when(jwtService.generateToken(any())).thenReturn("jwt");
        Mockito.lenient().when(jwtService.expirationSeconds()).thenReturn(60L);
    }

    private static User userWithId() {
        User user = new User();
        ReflectionTestUtils.setField(user, "id", UUID.randomUUID());
        return user;
    }

    @Test
    void knownGoogleAccount_signsIn() {
        User user = userWithId();
        user.setEmail("alexis@example.com");
        when(verifier.verify("tok")).thenReturn(Optional.of(VERIFIED));
        when(userRepository.findByGoogleSubject("sub-1")).thenReturn(Optional.of(user));

        AuthResponse response = service.login("tok");

        assertThat(response.accessToken()).isEqualTo("jwt");
        verify(userActivityService).recordActivity(user.getId());
        verify(userRepository, never()).saveAndFlush(any());
    }

    @Test
    void existingEmailAccount_isLinkedWhenGoogleVerifiedTheAddress() {
        User user = userWithId();
        user.setEmail("alexis@example.com");
        when(verifier.verify("tok")).thenReturn(Optional.of(VERIFIED));
        when(userRepository.findByGoogleSubject("sub-1")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("alexis@example.com")).thenReturn(Optional.of(user));

        service.login("tok");

        assertThat(user.getGoogleSubject()).isEqualTo("sub-1");
        assertThat(user.getEmailVerifiedAt()).isNotNull();
    }

    @Test
    void existingEmailAccount_isNotLinkedOnAnUnverifiedAddress() {
        when(verifier.verify("tok")).thenReturn(Optional.of(
                new GoogleIdentity("sub-1", "alexis@example.com", false, "Alexis", null)));
        when(userRepository.findByGoogleSubject("sub-1")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("alexis@example.com")).thenReturn(Optional.of(userWithId()));

        assertCode(() -> service.login("tok"), "auth.email-already-used");
    }

    @Test
    void newGoogleAccount_createsAConfirmedUser() {
        when(verifier.verify("tok")).thenReturn(Optional.of(VERIFIED));
        when(userRepository.findByGoogleSubject("sub-1")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("alexis@example.com")).thenReturn(Optional.empty());
        when(userRepository.existsByDisplayNameIgnoreCase("Alexis")).thenReturn(false);
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(invocation -> {
            User saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", UUID.randomUUID());
            return saved;
        });

        service.login("tok");

        ArgumentCaptor<User> created = ArgumentCaptor.forClass(User.class);
        verify(userRepository).saveAndFlush(created.capture());
        assertThat(created.getValue().getEmail()).isEqualTo("alexis@example.com");
        assertThat(created.getValue().getGoogleSubject()).isEqualTo("sub-1");
        assertThat(created.getValue().getDisplayName()).isEqualTo("Alexis");
        assertThat(created.getValue().getFirstName()).isEqualTo("Alexis");
        assertThat(created.getValue().getPasswordHash()).isNotBlank();
        assertThat(created.getValue().getEmailVerifiedAt()).isNotNull();
    }

    @Test
    void displayName_getsASuffixWhenTaken_andFallsBackForShortNames() {
        when(userRepository.existsByDisplayNameIgnoreCase(anyString())).thenAnswer(inv -> inv.getArgument(0).equals("Alexis"));

        assertThat(service.uniqueDisplayName("Alexis", "a@example.com")).matches("Alexis_\\d{4}");
        assertThat(service.uniqueDisplayName("Jo", "jo@example.com")).isEqualTo("athlete");
        assertThat(service.uniqueDisplayName(null, "marie.curie@example.com")).isEqualTo("mariecurie");
    }

    @Test
    void invalidToken_andDisabledConfig_areRefused() {
        when(verifier.verify("bad")).thenReturn(Optional.empty());
        assertCode(() -> service.login("bad"), "auth.google-invalid");

        GoogleAuthService disabled = new GoogleAuthService(
                new GoogleAuthProperties(""), verifier, userRepository, new BCryptPasswordEncoder(4), jwtService, userActivityService);
        assertCode(() -> disabled.login("tok"), "auth.google-disabled");
        assertThat(disabled.clientId()).isNull();
        assertThat(service.clientId()).isEqualTo("client-id");
    }

    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable call, String code) {
        assertThatThrownBy(call)
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo(code));
    }
}
