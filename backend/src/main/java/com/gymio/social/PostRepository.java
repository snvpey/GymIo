package com.gymio.social;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PostRepository extends JpaRepository<Post, UUID> {

    /** Posts of one author, minus the ids given (posts the viewer reported). */
    @Query("select p from Post p where p.author.id = :authorId and p.id not in :excluded")
    Page<Post> findByAuthorExcluding(
            @Param("authorId") UUID authorId, @Param("excluded") Collection<UUID> excluded, Pageable pageable);

    @Query("select p from Post p where p.author.id = :authorId and p.visibility = :visibility and p.id not in :excluded")
    Page<Post> findByAuthorAndVisibilityExcluding(
            @Param("authorId") UUID authorId,
            @Param("visibility") PostVisibility visibility,
            @Param("excluded") Collection<UUID> excluded,
            Pageable pageable);

    /** Home feed (GYM-201): posts of the given authors created before {@code before}, minus the ids given. */
    @Query("select p from Post p where p.author.id in :authorIds and p.createdAt < :before and p.id not in :excluded")
    List<Post> findFeedBefore(
            @Param("authorIds") Collection<UUID> authorIds,
            @Param("before") java.time.Instant before,
            @Param("excluded") Collection<UUID> excluded,
            Pageable pageable);

    /**
     * GYM-224 (« À découvrir »): PUBLIC posts of public profiles, minus the authors given (the
     * viewer, the accounts they follow or asked to follow, blocks either way) and the posts given
     * (posts the viewer reported).
     */
    @Query("select p from Post p where p.visibility = :visibility and p.author.publicProfile = true"
            + " and p.author.id not in :excludedAuthors and p.id not in :excludedPosts")
    Page<Post> findDiscover(
            @Param("visibility") PostVisibility visibility,
            @Param("excludedAuthors") Collection<UUID> excludedAuthors,
            @Param("excludedPosts") Collection<UUID> excludedPosts,
            Pageable pageable);

    List<Post> findByAuthor_IdOrderByCreatedAtAsc(UUID authorId);

    /** GYM-243: number of posts of one author (starter achievement « premier post »). */
    long countByAuthor_Id(UUID authorId);

    @Query("select p.imageUrl from Post p where p.author.id = :authorId and p.imageUrl is not null")
    List<String> findImageUrlsByAuthorId(@Param("authorId") UUID authorId);
}
