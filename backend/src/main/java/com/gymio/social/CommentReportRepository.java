package com.gymio.social;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CommentReportRepository extends JpaRepository<CommentReport, UUID> {

    boolean existsByCommentIdAndReporterId(UUID commentId, UUID reporterId);

    @Query("select r.commentId from CommentReport r where r.reporterId = :reporterId")
    List<UUID> findCommentIdsReportedBy(@Param("reporterId") UUID reporterId);

    long countByCommentId(UUID commentId);

    List<CommentReport> findByReporterId(UUID reporterId);

    /** Comments of {@code commentIds} with at least {@code threshold} reports (GYM-179). */
    @Query("select r.commentId from CommentReport r where r.commentId in :commentIds "
            + "group by r.commentId having count(r) >= :threshold")
    List<UUID> findCommentIdsWithAtLeast(
            @Param("commentIds") Collection<UUID> commentIds, @Param("threshold") long threshold);

    /** Every report, newest first, for the admin review. */
    List<CommentReport> findAllByOrderByCreatedAtDesc();

    @org.springframework.data.jpa.repository.Modifying
    @Query("delete from CommentReport r where r.commentId = :commentId")
    int deleteByCommentId(@Param("commentId") UUID commentId);
}
