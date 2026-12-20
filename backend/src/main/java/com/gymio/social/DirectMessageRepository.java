package com.gymio.social;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** GYM-203: private messages. */
public interface DirectMessageRepository extends JpaRepository<DirectMessage, UUID> {

    /** The latest messages of a conversation, most recent first (the caller reverses them). */
    List<DirectMessage> findByConversationIdOrderByCreatedAtDesc(UUID conversationId, Pageable pageable);

    /** Messages received by {@code userId} in a conversation and not read yet are marked read. */
    @Modifying
    @Query("update DirectMessage m set m.readAt = :now where m.conversationId = :conversationId "
            + "and m.senderId <> :userId and m.readAt is null")
    int markRead(@Param("conversationId") UUID conversationId, @Param("userId") UUID userId, @Param("now") Instant now);

    /** [conversationId, count] of the unread messages received by {@code userId}. */
    @Query("select m.conversationId, count(m) from DirectMessage m where m.conversationId in :conversationIds "
            + "and m.senderId <> :userId and m.readAt is null group by m.conversationId")
    List<Object[]> countUnreadByConversation(
            @Param("conversationIds") Collection<UUID> conversationIds, @Param("userId") UUID userId);

    List<DirectMessage> findBySenderIdOrderByCreatedAtAsc(UUID senderId);
}
