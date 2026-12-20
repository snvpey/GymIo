package com.gymio.social;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/** GYM-220: comments on notes and articles. */
public interface PostCommentRepository extends JpaRepository<PostComment, UUID> {

    List<PostComment> findByPostIdOrderByCreatedAtAsc(UUID postId);

    List<PostComment> findByAuthorIdOrderByCreatedAtAsc(UUID authorId);

    long countByPostId(UUID postId);
}
