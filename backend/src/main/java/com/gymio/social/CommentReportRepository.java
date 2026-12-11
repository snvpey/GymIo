package com.gymio.social;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CommentReportRepository extends JpaRepository<CommentReport, UUID> {

    boolean existsByCommentIdAndReporterId(UUID commentId, UUID reporterId);

    @Query("select r.commentId from CommentReport r where r.reporterId = :reporterId")
    List<UUID> findCommentIdsReportedBy(@Param("reporterId") UUID reporterId);
}
