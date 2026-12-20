package com.gymio.social;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PostReportRepository extends JpaRepository<PostReport, UUID> {

    boolean existsByPostIdAndReporterId(UUID postId, UUID reporterId);

    long countByPostId(UUID postId);

    @Query("select r.postId from PostReport r where r.reporterId = :reporterId")
    List<UUID> findPostIdsReportedBy(@Param("reporterId") UUID reporterId);

    List<PostReport> findByReporterIdOrderByCreatedAtAsc(UUID reporterId);
}
