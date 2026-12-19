package com.gymio.social;

import com.gymio.user.User;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserBlockRepository extends JpaRepository<UserBlock, UUID> {

    boolean existsByBlockerIdAndBlockedId(UUID blockerId, UUID blockedId);

    List<UserBlock> findByBlockerId(UUID blockerId);

    @Modifying
    @Query("delete from UserBlock b where b.blockerId = :blockerId and b.blockedId = :blockedId")
    int deletePair(@Param("blockerId") UUID blockerId, @Param("blockedId") UUID blockedId);

    /** True when either user blocked the other. */
    default boolean existsBetween(UUID a, UUID b) {
        return existsByBlockerIdAndBlockedId(a, b) || existsByBlockerIdAndBlockedId(b, a);
    }

    /** Ids of the users {@code userId} blocked or was blocked by: hidden from each other's search. */
    default List<UUID> findHiddenUserIds(UUID userId) {
        List<UUID> hidden = new java.util.ArrayList<>(findBlockedIds(userId));
        hidden.addAll(findBlockerIds(userId));
        return hidden;
    }

    @Query("select b.blockedId from UserBlock b where b.blockerId = :userId")
    List<UUID> findBlockedIds(@Param("userId") UUID userId);

    @Query("select b.blockerId from UserBlock b where b.blockedId = :userId")
    List<UUID> findBlockerIds(@Param("userId") UUID userId);

    @Query("select u from User u where u.id in (select b.blockedId from UserBlock b where b.blockerId = :userId) "
            + "order by lower(u.displayName)")
    List<User> findBlockedUsers(@Param("userId") UUID userId);
}
