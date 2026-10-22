package com.gymio.privacy;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConsentRepository extends JpaRepository<Consent, UUID> {

    List<Consent> findByUserId(UUID userId);

    Optional<Consent> findByUserIdAndConsentType(UUID userId, String consentType);

    boolean existsByUserIdAndConsentTypeAndGrantedTrue(UUID userId, String consentType);
}
