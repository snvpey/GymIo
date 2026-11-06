package com.gymio.auth.verification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.common.error.BusinessRuleException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AccountTokenServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-06T10:00:00Z");
    private static final UUID USER_ID = UUID.randomUUID();

    @Mock
    private AccountTokenRepository repository;

    private AccountTokenService service;

    @BeforeEach
    void setUp() {
        service = new AccountTokenService(repository, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void issue_storesOnlyTheHashAndRetiresOlderTokens() {
        String raw = service.issue(USER_ID, AccountTokenPurpose.PASSWORD_RESET);

        ArgumentCaptor<AccountToken> saved = ArgumentCaptor.forClass(AccountToken.class);
        verify(repository).retireUnused(USER_ID, AccountTokenPurpose.PASSWORD_RESET, NOW);
        verify(repository).save(saved.capture());
        assertThat(raw).hasSizeGreaterThanOrEqualTo(43).doesNotContain("=", "+", "/");
        assertThat(saved.getValue().getTokenHash()).isEqualTo(AccountTokenService.hash(raw)).isNotEqualTo(raw);
        assertThat(saved.getValue().getExpiresAt()).isEqualTo(NOW.plus(Duration.ofHours(1)));
    }

    @Test
    void issue_returnsADifferentTokenEachTime() {
        assertThat(service.issue(USER_ID, AccountTokenPurpose.EMAIL_VERIFICATION))
                .isNotEqualTo(service.issue(USER_ID, AccountTokenPurpose.EMAIL_VERIFICATION));
    }

    @Test
    void consume_marksTokenUsedAndReturnsOwner() {
        AccountToken token = new AccountToken(USER_ID, AccountTokenPurpose.EMAIL_VERIFICATION, "h", NOW.minusSeconds(60));
        when(repository.findByTokenHashAndPurpose(AccountTokenService.hash("raw"), AccountTokenPurpose.EMAIL_VERIFICATION))
                .thenReturn(Optional.of(token));

        assertThat(service.consume("raw", AccountTokenPurpose.EMAIL_VERIFICATION)).isEqualTo(USER_ID);
        assertThat(token.getUsedAt()).isEqualTo(NOW);
    }

    @Test
    void consume_rejectsExpiredToken() {
        AccountToken token = new AccountToken(USER_ID, AccountTokenPurpose.PASSWORD_RESET, "h", NOW.minus(Duration.ofHours(2)));
        when(repository.findByTokenHashAndPurpose(any(), eq(AccountTokenPurpose.PASSWORD_RESET)))
                .thenReturn(Optional.of(token));

        assertInvalid(() -> service.consume("raw", AccountTokenPurpose.PASSWORD_RESET));
    }

    @Test
    void consume_rejectsAlreadyUsedToken() {
        AccountToken token = new AccountToken(USER_ID, AccountTokenPurpose.PASSWORD_RESET, "h", NOW.minusSeconds(60));
        token.setUsedAt(NOW.minusSeconds(30));
        when(repository.findByTokenHashAndPurpose(any(), eq(AccountTokenPurpose.PASSWORD_RESET)))
                .thenReturn(Optional.of(token));

        assertInvalid(() -> service.consume("raw", AccountTokenPurpose.PASSWORD_RESET));
    }

    @Test
    void consume_rejectsUnknownOrBlankToken() {
        when(repository.findByTokenHashAndPurpose(any(), eq(AccountTokenPurpose.PASSWORD_RESET)))
                .thenReturn(Optional.empty());

        assertInvalid(() -> service.consume("unknown", AccountTokenPurpose.PASSWORD_RESET));
        assertInvalid(() -> service.consume(" ", AccountTokenPurpose.PASSWORD_RESET));
    }

    @Test
    void issuedWithin_comparesLatestTokenWithCooldown() {
        when(repository.findFirstByUserIdAndPurposeOrderByCreatedAtDesc(USER_ID, AccountTokenPurpose.EMAIL_VERIFICATION))
                .thenReturn(Optional.of(new AccountToken(USER_ID, AccountTokenPurpose.EMAIL_VERIFICATION, "h", NOW.minusSeconds(30))));

        assertThat(service.issuedWithin(USER_ID, AccountTokenPurpose.EMAIL_VERIFICATION, Duration.ofSeconds(60))).isTrue();
        assertThat(service.issuedWithin(USER_ID, AccountTokenPurpose.EMAIL_VERIFICATION, Duration.ofSeconds(10))).isFalse();
    }

    private static void assertInvalid(org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call)
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getErrorCode())
                        .isEqualTo(AccountTokenService.INVALID_TOKEN_ERROR));
    }
}
