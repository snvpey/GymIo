package com.gymio.social;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProfileReportRepository extends JpaRepository<ProfileReport, UUID> {

    boolean existsByReportedIdAndReporterId(UUID reportedId, UUID reporterId);

    long countByReportedId(UUID reportedId);

    List<ProfileReport> findByReporterIdOrderByCreatedAtAsc(UUID reporterId);
}
