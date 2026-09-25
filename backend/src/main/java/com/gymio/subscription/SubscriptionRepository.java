package com.gymio.subscription;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SubscriptionRepository extends JpaRepository<Subscription, UUID> {

    Optional<Subscription> findFirstByUserIdAndEndDateIsNull(UUID userId);

    Page<Subscription> findByUserIdOrderByStartDateDesc(UUID userId, Pageable pageable);
}
