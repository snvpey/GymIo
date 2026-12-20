package com.gymio.social;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FollowEventRepository extends JpaRepository<FollowEvent, UUID> {

    /** Events of the given type on the accounts following {@code userId} since {@code since}. */
    @Query("select count(e) from FollowEvent e where e.followedId = :userId and e.type = :type and e.occurredAt >= :since")
    long countOnFollowers(
            @Param("userId") UUID userId, @Param("type") FollowEventType type, @Param("since") Instant since);

    /** Events of the given type on the accounts {@code userId} follows since {@code since}. */
    @Query("select count(e) from FollowEvent e where e.followerId = :userId and e.type = :type and e.occurredAt >= :since")
    long countOnFollowing(
            @Param("userId") UUID userId, @Param("type") FollowEventType type, @Param("since") Instant since);

    /** GYM-200: follows received since {@code since}, most recent first. */
    java.util.List<FollowEvent> findByFollowedIdAndTypeAndOccurredAtAfterOrderByOccurredAtDesc(
            UUID followedId, FollowEventType type, java.time.Instant since, org.springframework.data.domain.Pageable pageable);
}
