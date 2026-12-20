package com.gymio.social;

import com.gymio.user.User;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FollowRepository extends JpaRepository<Follow, UUID> {

    Optional<Follow> findByFollowerIdAndFollowedId(UUID followerId, UUID followedId);

    List<Follow> findByFollowerId(UUID followerId);

    List<Follow> findByFollowedId(UUID followedId);

    @Modifying
    @Query("delete from Follow f where f.followerId = :followerId and f.followedId = :followedId")
    int deletePair(@Param("followerId") UUID followerId, @Param("followedId") UUID followedId);

    @Query("select f.followedId from Follow f where f.followerId = :userId and f.status = :status")
    List<UUID> findFollowedIds(@Param("userId") UUID userId, @Param("status") FollowStatus status);

    @Query("select f.followerId from Follow f where f.followedId = :userId and f.status = :status")
    List<UUID> findFollowerIds(@Param("userId") UUID userId, @Param("status") FollowStatus status);

    long countByFollowedIdAndStatus(UUID followedId, FollowStatus status);

    long countByFollowerIdAndStatus(UUID followerId, FollowStatus status);

    /** Users following {@code userId} with the given status, by user name. */
    @Query("select u from User u where u.id in "
            + "(select f.followerId from Follow f where f.followedId = :userId and f.status = :status) "
            + "order by lower(u.displayName)")
    List<User> findFollowers(@Param("userId") UUID userId, @Param("status") FollowStatus status);

    /** Users {@code userId} follows with the given status, by user name. */
    @Query("select u from User u where u.id in "
            + "(select f.followedId from Follow f where f.followerId = :userId and f.status = :status) "
            + "order by lower(u.displayName)")
    List<User> findFollowing(@Param("userId") UUID userId, @Param("status") FollowStatus status);

    /** Accepts every pending request to {@code userId}, used when the profile goes public. */
    @Modifying
    @Query("update Follow f set f.status = :accepted, f.acceptedAt = :now "
            + "where f.followedId = :userId and f.status = :pending")
    int acceptAllPending(
            @Param("userId") UUID userId,
            @Param("accepted") FollowStatus accepted,
            @Param("pending") FollowStatus pending,
            @Param("now") Instant now);

    /** GYM-200: follow requests received and not answered yet, most recent first. */
    List<Follow> findByFollowedIdAndStatusOrderByCreatedAtDesc(UUID followedId, FollowStatus status);
}
