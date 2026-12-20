package com.gymio.social;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** GYM-203: reports of private messages. */
public interface MessageReportRepository extends JpaRepository<MessageReport, UUID> {

    boolean existsByMessageIdAndReporterId(UUID messageId, UUID reporterId);

    @Query("select r.messageId from MessageReport r where r.reporterId = :reporterId")
    List<UUID> findMessageIdsReportedBy(@Param("reporterId") UUID reporterId);

    long countByMessageId(UUID messageId);

    List<MessageReport> findByReporterIdOrderByCreatedAtAsc(UUID reporterId);
}
