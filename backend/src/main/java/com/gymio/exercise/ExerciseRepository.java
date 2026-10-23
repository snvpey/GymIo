package com.gymio.exercise;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface ExerciseRepository extends JpaRepository<Exercise, UUID>, JpaSpecificationExecutor<Exercise> {

    /** Custom exercises created by this user (data export, KAN-109). */
    List<Exercise> findByOwnerUser_Id(UUID ownerUserId);
}
