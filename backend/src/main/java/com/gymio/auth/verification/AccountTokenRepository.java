package com.gymio.auth.verification;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AccountTokenRepository extends JpaRepository<AccountToken, UUID> {

    Optional<AccountToken> findByTokenHashAndPurpose(String tokenHash, AccountTokenPurpose purpose);

    Optional<AccountToken> findFirstByUserIdAndPurposeOrderByCreatedAtDesc(UUID userId, AccountTokenPurpose purpose);

    /** Retires every still-unused token of this kind, so only the latest link sent works. */
    @Modifying
    @Query("update AccountToken t set t.usedAt = :now "
            + "where t.userId = :userId and t.purpose = :purpose and t.usedAt is null")
    int retireUnused(
            @Param("userId") UUID userId, @Param("purpose") AccountTokenPurpose purpose, @Param("now") Instant now);
}
