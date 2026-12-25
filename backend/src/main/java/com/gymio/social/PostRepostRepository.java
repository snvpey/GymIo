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

/** GYM-222: reposts of notes and articles. */
public interface PostRepostRepository extends JpaRepository<PostRepost, UUID> {

    boolean existsByPostIdAndUserId(UUID postId, UUID userId);

    @Modifying
    @Query("delete from PostRepost r where r.postId = :postId and r.userId = :userId")
    int deletePair(@Param("postId") UUID postId, @Param("userId") UUID userId);

    long countByPostId(UUID postId);

    List<PostRepost> findByUserIdOrderByCreatedAtAsc(UUID userId);

    /** GYM-235: reposts of one account, most recent first (Repartages tab of the profile). */
    List<PostRepost> findByUserIdOrderByCreatedAtDesc(UUID userId);

    /**
     * Home feed: reposts by the given accounts made before {@code before}, most recent first. Only
     * the reposts that may still be read: the post is PUBLIC, its author's profile is public, the
     * author is not in {@code hiddenAuthorIds} (accounts the viewer blocked or was blocked by),
     * the post is not in {@code excluded} (posts the viewer reported) and no block stands between
     * the reposter and the author.
     */
    @Query("select r from PostRepost r, Post p where p.id = r.postId and r.userId in :userIds"
            + " and r.createdAt < :before and p.visibility = :visibility and p.author.publicProfile = true"
            + " and p.id not in :excluded and p.author.id not in :hiddenAuthorIds"
            + " and not exists (select b from UserBlock b where (b.blockerId = r.userId and b.blockedId = p.author.id)"
            + " or (b.blockerId = p.author.id and b.blockedId = r.userId))"
            + " order by r.createdAt desc")
    List<PostRepost> findFeedBefore(
            @Param("userIds") Collection<UUID> userIds,
            @Param("before") Instant before,
            @Param("visibility") PostVisibility visibility,
            @Param("excluded") Collection<UUID> excluded,
            @Param("hiddenAuthorIds") Collection<UUID> hiddenAuthorIds,
            Pageable pageable);
}
