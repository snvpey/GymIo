package com.gymio.social;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** GYM-220: reports of comments written on posts. */
public interface PostCommentReportRepository extends JpaRepository<PostCommentReport, UUID> {

    boolean existsByCommentIdAndReporterId(UUID commentId, UUID reporterId);

    @Query("select r.commentId from PostCommentReport r where r.reporterId = :reporterId")
    List<UUID> findCommentIdsReportedBy(@Param("reporterId") UUID reporterId);

    long countByCommentId(UUID commentId);

    List<PostCommentReport> findByReporterId(UUID reporterId);

    /** Comments of {@code commentIds} with at least {@code threshold} reports (same rule as GYM-179). */
    @Query("select r.commentId from PostCommentReport r where r.commentId in :commentIds "
            + "group by r.commentId having count(r) >= :threshold")
    List<UUID> findCommentIdsWithAtLeast(
            @Param("commentIds") Collection<UUID> commentIds, @Param("threshold") long threshold);
}
