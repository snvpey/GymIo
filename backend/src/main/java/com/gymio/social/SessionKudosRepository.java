package com.gymio.social;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SessionKudosRepository extends JpaRepository<SessionKudos, UUID> {

    boolean existsBySessionIdAndUserId(UUID sessionId, UUID userId);

    @Modifying
    @Query("delete from SessionKudos k where k.sessionId = :sessionId and k.userId = :userId")
    int deletePair(@Param("sessionId") UUID sessionId, @Param("userId") UUID userId);

    /** [sessionId, count] rows, for the feed. */
    @Query("select k.sessionId, count(k) from SessionKudos k where k.sessionId in :sessionIds group by k.sessionId")
    List<Object[]> countBySessionIds(@Param("sessionIds") Collection<UUID> sessionIds);

    @Query("select k.sessionId from SessionKudos k where k.userId = :userId and k.sessionId in :sessionIds")
    List<UUID> findSessionIdsGivenBy(@Param("userId") UUID userId, @Param("sessionIds") Collection<UUID> sessionIds);

    long countBySessionId(UUID sessionId);

    List<SessionKudos> findByUserId(UUID userId);
}
