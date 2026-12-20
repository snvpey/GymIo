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

    List<PostKudos> findByUserId(UUID userId);
}
