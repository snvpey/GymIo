package com.gymio.social;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** GYM-203: conversations, one per ordered pair. */
public interface ConversationRepository extends JpaRepository<Conversation, UUID> {

    Optional<Conversation> findByUserAIdAndUserBId(UUID userAId, UUID userBId);

    /** Conversations of the user that have at least one message, most recent first. */
    @Query("select c from Conversation c where (c.userAId = :userId or c.userBId = :userId) "
            + "and c.lastMessageAt is not null order by c.lastMessageAt desc")
    List<Conversation> findActiveOf(@Param("userId") UUID userId);

    @Query("select c from Conversation c where c.userAId = :userId or c.userBId = :userId order by c.createdAt")
    List<Conversation> findAllOf(@Param("userId") UUID userId);
}
