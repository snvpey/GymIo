package com.gymio.social;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SessionCommentRepository extends JpaRepository<SessionComment, UUID> {

    List<SessionComment> findBySessionIdOrderByCreatedAtAsc(UUID sessionId);

    List<SessionComment> findByAuthorIdOrderByCreatedAtAsc(UUID authorId);

    /** [sessionId, count] rows, for the feed. */
    @Query("select c.sessionId, count(c) from SessionComment c where c.sessionId in :sessionIds group by c.sessionId")
    List<Object[]> countBySessionIds(@Param("sessionIds") Collection<UUID> sessionIds);

    /** GYM-200: comments written by others on the sessions of {@code ownerId} since {@code since}, most recent first. */
    @Query("select c from SessionComment c, WorkoutSession s where s.id = c.sessionId "
            + "and s.user.id = :ownerId and c.authorId <> :ownerId and c.createdAt > :since order by c.createdAt desc")
    List<SessionComment> findReceived(
            @Param("ownerId") UUID ownerId,
            @Param("since") java.time.Instant since,
            org.springframework.data.domain.Pageable pageable);
}
