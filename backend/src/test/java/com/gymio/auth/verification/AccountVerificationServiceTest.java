package com.gymio.auth.verification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.notification.EmailMessage;
import com.gymio.notification.EmailSender;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AccountVerificationServiceTest {

    private static final EmailMessage MESSAGE = new EmailMessage("a@example.com", "s", "<p>h</p>", "t");

    @Mock
    private UserRepository userRepository;

    @Mock
    private AccountTokenService tokenService;

    @Mock
    private AccountEmails emails;

    @Mock
    private EmailSender emailSender;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    private AccountVerificationService service;
    private User user;
    private UUID userId;

    @BeforeEach
    void setUp() {
        service = new AccountVerificationService(userRepository, tokenService, emails, emailSender, passwordEncoder);
        user = new User();
        userId = UUID.randomUUID();
        ReflectionTestUtils.setField(user, "id", userId);
        user.setEmail("a@example.com");
        user.setPasswordHash(passwordEncoder.encode("old-password"));
    }

    @Test
    void sendEmailVerification_issuesTokenAndSends() {
        when(tokenService.issue(userId, AccountTokenPurpose.EMAIL_VERIFICATION)).thenReturn("raw");
        when(emails.emailVerification(user, "raw")).thenReturn(MESSAGE);

        service.sendEmailVerification(user);

        verify(emailSender).send(MESSAGE);
    }

    @Test
    void sendEmailVerification_neverFailsTheCaller() {
        when(tokenService.issue(userId, AccountTokenPurpose.EMAIL_VERIFICATION)).thenReturn("raw");
        when(emails.emailVerification(user, "raw")).thenThrow(new IllegalStateException("missing message"));

        service.sendEmailVerification(user);

        verifyNoInteractions(emailSender);
    }

    @Test
    void sendEmailVerification_skipsAlreadyVerifiedUser() {
        user.setEmailVerifiedAt(Instant.now());

        service.sendEmailVerification(user);

        verifyNoInteractions(tokenService, emailSender);
    }

    @Test
    void resend_isThrottled() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(tokenService.issuedWithin(eq(userId), eq(AccountTokenPurpose.EMAIL_VERIFICATION), any())).thenReturn(true);

        assertCode(() -> service.resendEmailVerification(userId), "auth.email-too-soon");
        verifyNoInteractions(emailSender);
    }

    @Test
    void resend_reportsProviderFailure() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(tokenService.issue(userId, AccountTokenPurpose.EMAIL_VERIFICATION)).thenReturn("raw");
        when(emails.emailVerification(user, "raw")).thenReturn(MESSAGE);
        when(emailSender.send(MESSAGE)).thenReturn(false);

        assertCode(() -> service.resendEmailVerification(userId), "auth.email-send-failed");
    }

    @Test
    void resend_rejectsVerifiedUser() {
        user.setEmailVerifiedAt(Instant.now());
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        assertCode(() -> service.resendEmailVerification(userId), "auth.email-already-verified");
    }

    @Test
    void verifyEmail_setsVerifiedAt() {
        when(tokenService.consume("raw", AccountTokenPurpose.EMAIL_VERIFICATION)).thenReturn(userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        service.verifyEmail("raw");

        assertThat(user.getEmailVerifiedAt()).isNotNull();
    }

    @Test
    void requestPasswordReset_unknownEmailDoesNothing() {
        when(userRepository.findByEmail("nobody@example.com")).thenReturn(Optional.empty());

        service.requestPasswordReset(" Nobody@Example.com ");

        verifyNoInteractions(tokenService, emailSender);
    }

    @Test
    void requestPasswordReset_sendsLinkToKnownUser() {
        when(userRepository.findByEmail("a@example.com")).thenReturn(Optional.of(user));
        when(tokenService.issue(userId, AccountTokenPurpose.PASSWORD_RESET)).thenReturn("raw");
        when(emails.passwordReset(user, "raw")).thenReturn(MESSAGE);

        service.requestPasswordReset("a@example.com");

        verify(emailSender).send(MESSAGE);
    }

    @Test
    void requestPasswordReset_throttledSilently() {
        when(userRepository.findByEmail("a@example.com")).thenReturn(Optional.of(user));
        when(tokenService.issuedWithin(eq(userId), eq(AccountTokenPurpose.PASSWORD_RESET), any())).thenReturn(true);

        service.requestPasswordReset("a@example.com");

        verify(tokenService, never()).issue(any(), any());
        verifyNoInteractions(emailSender);
    }

    @Test
    void resetPassword_changesHashAndConfirmsEmail() {
        when(tokenService.consume("raw", AccountTokenPurpose.PASSWORD_RESET)).thenReturn(userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        service.resetPassword("raw", "new-password-1");

        assertThat(passwordEncoder.matches("new-password-1", user.getPasswordHash())).isTrue();
        assertThat(passwordEncoder.matches("old-password", user.getPasswordHash())).isFalse();
        assertThat(user.getEmailVerifiedAt()).isNotNull();
    }

    @Test
    void resetPassword_invalidTokenLeavesPasswordUntouched() {
        when(tokenService.consume(anyString(), eq(AccountTokenPurpose.PASSWORD_RESET)))
                .thenThrow(new BusinessRuleException(AccountTokenService.INVALID_TOKEN_ERROR, "invalid"));

        assertCode(() -> service.resetPassword("bad", "new-password-1"), AccountTokenService.INVALID_TOKEN_ERROR);
        assertThat(passwordEncoder.matches("old-password", user.getPasswordHash())).isTrue();
    }

    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable call, String code) {
        assertThatThrownBy(call)
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo(code));
    }
}
