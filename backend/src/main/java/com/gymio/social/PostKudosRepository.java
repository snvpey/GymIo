package com.gymio.social;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** GYM-220: « Bravo » on notes and articles. */
public interface PostKudosRepository extends JpaRepository<PostKudos, UUID> {

    boolean existsByPostIdAndUserId(UUID postId, UUID userId);

    @Modifying
    @Query("delete from PostKudos k where k.postId = :postId and k.userId = :userId")
    int deletePair(@Param("postId") UUID postId, @Param("userId") UUID userId);

    long countByPostId(UUID postId);

    /** GYM-235: « Bravo » given by others on all the posts of {@code authorId}. */
    @Query("select count(k) from PostKudos k, Post p where p.id = k.postId "
            + "and p.author.id = :authorId and k.userId <> :authorId")
    long countReceived(@Param("authorId") UUID authorId);

    List<PostKudos> findByUserId(UUID userId);
}
