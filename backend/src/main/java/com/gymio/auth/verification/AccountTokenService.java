package com.gymio.auth.verification;

import com.gymio.common.error.BusinessRuleException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Issues and consumes the single-use tokens put in confirmation and reset links. The raw token
 * (256 random bits, URL safe) only exists in the e-mail; the table keeps its SHA-256.
 */
@Service
public class AccountTokenService {

    static final String INVALID_TOKEN_ERROR = "auth.token-invalid";

    private static final SecureRandom RANDOM = new SecureRandom();

    private final AccountTokenRepository repository;
    private final Clock clock;

    @Autowired
    public AccountTokenService(AccountTokenRepository repository) {
        this(repository, Clock.systemUTC());
    }

    AccountTokenService(AccountTokenRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    /** Creates a new token and retires the previous unused ones of the same purpose. */
    @Transactional
    public String issue(UUID userId, AccountTokenPurpose purpose) {
        Instant now = clock.instant();
        repository.retireUnused(userId, purpose, now);
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        repository.save(new AccountToken(userId, purpose, hash(rawToken), now));
        return rawToken;
    }

    /**
     * Marks the token as used and returns its owner.
     *
     * @throws BusinessRuleException auth.token-invalid when unknown, already used or expired
     */
    @Transactional
    public UUID consume(String rawToken, AccountTokenPurpose purpose) {
        if (rawToken == null || rawToken.isBlank()) {
            throw invalid();
        }
        Instant now = clock.instant();
        AccountToken token = repository
                .findByTokenHashAndPurpose(hash(rawToken.trim()), purpose)
                .filter(candidate -> candidate.isUsable(now))
                .orElseThrow(AccountTokenService::invalid);
        token.setUsedAt(now);
        return token.getUserId();
    }

    /** True when a token of this purpose was issued less than {@code cooldown} ago. */
    @Transactional(readOnly = true)
    public boolean issuedWithin(UUID userId, AccountTokenPurpose purpose, Duration cooldown) {
        Optional<AccountToken> latest = repository.findFirstByUserIdAndPurposeOrderByCreatedAtDesc(userId, purpose);
        return latest.isPresent() && latest.get().getCreatedAt().isAfter(clock.instant().minus(cooldown));
    }

    static String hash(String rawToken) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    private static BusinessRuleException invalid() {
        return new BusinessRuleException(INVALID_TOKEN_ERROR, "This link is invalid or has expired");
    }
}
