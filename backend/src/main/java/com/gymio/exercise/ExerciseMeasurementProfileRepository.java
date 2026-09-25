package com.gymio.exercise;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExerciseMeasurementProfileRepository extends JpaRepository<ExerciseMeasurementProfile, UUID> {

    List<ExerciseMeasurementProfile> findByExerciseId(UUID exerciseId);

    List<ExerciseMeasurementProfile> findByExerciseIdIn(List<UUID> exerciseIds);
}
