package com.gymio.user;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BodyMeasurementRepository extends JpaRepository<BodyMeasurement, UUID> {

    Optional<BodyMeasurement> findFirstByUserIdOrderByMeasuredAtDesc(UUID userId);

    /** Latest measurement that actually carries a weight (a row may only hold circumferences). */
    Optional<BodyMeasurement> findFirstByUserIdAndWeightKgIsNotNullOrderByMeasuredAtDesc(UUID userId);

    Page<BodyMeasurement> findByUserIdOrderByMeasuredAtDesc(UUID userId, Pageable pageable);

    long countByUserId(UUID userId);

    @Modifying
    @Query("delete from BodyMeasurement m where m.user.id = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
