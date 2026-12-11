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
}
