package com.gymio.constraint;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PhysicalConstraintRepository extends JpaRepository<PhysicalConstraint, UUID> {

    List<PhysicalConstraint> findByUserIdOrderByBodyAreaAsc(UUID userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from PhysicalConstraint pc where pc.user.id = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
