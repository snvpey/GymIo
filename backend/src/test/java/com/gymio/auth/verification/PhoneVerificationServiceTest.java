package com.gymio.auth.verification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.notification.SmsVerifier;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class PhoneVerificationServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-06T10:00:00Z");

    @Mock
    private UserRepository userRepository;

    @Mock
    private SmsVerifier smsVerifier;

    private PhoneVerificationService service;
    private User user;
    private UUID userId;

    @BeforeEach
    void setUp() {
        service = new PhoneVerificationService(userRepository, smsVerifier, Clock.fixed(NOW, ZoneOffset.UTC));
        userId = UUID.randomUUID();
        user = new User();
        ReflectionTestUtils.setField(user, "id", userId);
        Mockito.lenient().when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        Mockito.lenient().when(smsVerifier.isAvailable()).thenReturn(true);
    }

    @Test
    void toE164_normalizesCommonFormats() {
        assertThat(PhoneVerificationService.toE164("+33 6 12 34 56 78")).isEqualTo("+33612345678");
        assertThat(PhoneVerificationService.toE164("0033.6.12.34.56.78")).isEqualTo("+33612345678");
        assertThat(PhoneVerificationService.toE164("+1 (415) 555-0100")).isEqualTo("+14155550100");
    }

    @Test
    void toE164_rejectsNumberWithoutCountryCode() {
        assertCode(() -> PhoneVerificationService.toE164("06 12 34 56 78"), "auth.phone-invalid");
    }

    @Test
    void sendCode_usesStoredNumber() {
        user.setPhoneNumber("+33 6 12 34 56 78");
        when(smsVerifier.sendCode("+33612345678")).thenReturn(true);

        service.sendCode(userId, null);

        assertThat(user.getPhoneCodeSentAt()).isEqualTo(NOW);
    }

    @Test
    void sendCode_newNumberReplacesOldOneAndClearsVerification() {
        user.setPhoneNumber("+33 6 00 00 00 00");
        user.setPhoneVerifiedAt(NOW.minusSeconds(3600));
        when(smsVerifier.sendCode("+33711223344")).thenReturn(true);

        service.sendCode(userId, "+33 7 11 22 33 44");

        assertThat(user.getPhoneNumber()).isEqualTo("+33 7 11 22 33 44");
        assertThat(user.getPhoneVerifiedAt()).isNull();
    }

    @Test
    void sendCode_isThrottled() {
        user.setPhoneNumber("+33612345678");
        user.setPhoneCodeSentAt(NOW.minusSeconds(20));

        assertCode(() -> service.sendCode(userId, null), "auth.phone-code-too-soon");
        verify(smsVerifier, never()).sendCode(any());
    }

    @Test
    void sendCode_failsWhenSmsUnavailable() {
        when(smsVerifier.isAvailable()).thenReturn(false);

        assertCode(() -> service.sendCode(userId, "+33612345678"), "auth.sms-unavailable");
    }

    @Test
    void sendCode_requiresANumber() {
        assertCode(() -> service.sendCode(userId, " "), "auth.phone-missing");
    }

    @Test
    void sendCode_reportsProviderFailure() {
        user.setPhoneNumber("+33612345678");
        when(smsVerifier.sendCode("+33612345678")).thenReturn(false);

        assertCode(() -> service.sendCode(userId, null), "auth.sms-send-failed");
        assertThat(user.getPhoneCodeSentAt()).isNull();
    }

    @Test
    void verifyCode_marksPhoneVerified() {
        user.setPhoneNumber("+33 6 12 34 56 78");
        when(smsVerifier.checkCode("+33612345678", "123456")).thenReturn(true);

        UserSummaryResponse response = service.verifyCode(userId, "123456");

        assertThat(user.getPhoneVerifiedAt()).isEqualTo(NOW);
        assertThat(response.phoneVerified()).isTrue();
    }

    @Test
    void verifyCode_rejectsWrongCode() {
        user.setPhoneNumber("+33612345678");
        when(smsVerifier.checkCode("+33612345678", "000000")).thenReturn(false);

        assertCode(() -> service.verifyCode(userId, "000000"), "auth.phone-code-invalid");
        assertThat(user.getPhoneVerifiedAt()).isNull();
    }

    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable call, String code) {
        assertThatThrownBy(call)
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode()).isEqualTo(code));
    }
}
