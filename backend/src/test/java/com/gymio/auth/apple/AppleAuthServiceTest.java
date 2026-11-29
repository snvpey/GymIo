package com.gymio.auth.apple;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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
class AppleAuthServiceTest {

    private static final AppleIdentity VERIFIED = new AppleIdentity("apple-1", "Alexis@Example.com", true);

    @Mock
    private AppleIdTokenVerifier verifier;

    @Mock
    private AppleTokenClient tokenClient;

    @Mock
    private UserRepository userRepository;

    @Mock
    private JwtService jwtService;

    @Mock
    private UserActivityService userActivityService;

    private AppleAuthService service;

    @BeforeEach
    void setUp() {
        service = new AppleAuthService(
                new AppleAuthProperties("com.gymio.app", "", "", ""),
                verifier,
                tokenClient,
                userRepository,
                new BCryptPasswordEncoder(4),
                jwtService,
                userActivityService);
        Mockito.lenient().when(jwtService.generateToken(any())).thenReturn("jwt");
        Mockito.lenient().when(jwtService.expirationSeconds()).thenReturn(60L);
        Mockito.lenient().when(tokenClient.exchangeCodeForRefreshToken(any())).thenReturn(Optional.empty());
    }

    private static User userWithId() {
        User user = new User();
        ReflectionTestUtils.setField(user, "id", UUID.randomUUID());
        return user;
    }

    @Test
    void knownAppleAccount_signsIn_evenWithoutEmailInToken() {
        User user = userWithId();
        when(verifier.verify("tok")).thenReturn(Optional.of(new AppleIdentity("apple-1", null, false)));
        when(userRepository.findByAppleSubject("apple-1")).thenReturn(Optional.of(user));

        assertThat(service.login("tok", null, null, null).accessToken()).isEqualTo("jwt");
        verify(userRepository, never()).saveAndFlush(any());
    }

    @Test
    void existingEmailAccount_isLinked() {
        User user = userWithId();
        user.setEmail("alexis@example.com");
        when(verifier.verify("tok")).thenReturn(Optional.of(VERIFIED));
        when(userRepository.findByAppleSubject("apple-1")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("alexis@example.com")).thenReturn(Optional.of(user));

        service.login("tok", null, null, null);

        assertThat(user.getAppleSubject()).isEqualTo("apple-1");
        assertThat(user.getEmailVerifiedAt()).isNotNull();
    }

    @Test
    void newAccount_usesTheNameSentByTheApp_andStoresTheRefreshToken() {
        when(verifier.verify("tok")).thenReturn(Optional.of(VERIFIED));
        when(userRepository.findByAppleSubject("apple-1")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("alexis@example.com")).thenReturn(Optional.empty());
        when(userRepository.existsByDisplayNameIgnoreCase(anyString())).thenReturn(false);
        when(userRepository.saveAndFlush(any())).thenAnswer(invocation -> {
            User saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", UUID.randomUUID());
            return saved;
        });
        when(tokenClient.exchangeCodeForRefreshToken("code")).thenReturn(Optional.of("refresh"));

        service.login("tok", "code", "Alexis", "Hummel");

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).saveAndFlush(captor.capture());
        User created = captor.getValue();
        assertThat(created.getEmail()).isEqualTo("alexis@example.com");
        assertThat(created.getFirstName()).isEqualTo("Alexis");
        assertThat(created.getDisplayName()).isEqualTo("Alexis");
        assertThat(created.getAppleRefreshToken()).isEqualTo("refresh");
    }

    @Test
    void invalidToken_unverifiedLink_orDisabled_areRefused() {
        when(verifier.verify("bad")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.login("bad", null, null, null)).isInstanceOf(BusinessRuleException.class);

        User user = userWithId();
        when(verifier.verify("tok")).thenReturn(Optional.of(new AppleIdentity("apple-2", "alexis@example.com", false)));
        when(userRepository.findByAppleSubject("apple-2")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("alexis@example.com")).thenReturn(Optional.of(user));
        assertThatThrownBy(() -> service.login("tok", null, null, null)).isInstanceOf(BusinessRuleException.class);

        AppleAuthService disabled = new AppleAuthService(
                new AppleAuthProperties("", "", "", ""),
                verifier,
                tokenClient,
                userRepository,
                new BCryptPasswordEncoder(4),
                jwtService,
                userActivityService);
        assertThatThrownBy(() -> disabled.login("tok", null, null, null)).isInstanceOf(BusinessRuleException.class);
    }
}
