package com.gymio.exercise;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExerciseMuscleRepository extends JpaRepository<ExerciseMuscle, UUID> {

    List<ExerciseMuscle> findByExerciseId(UUID exerciseId);

    List<ExerciseMuscle> findByExerciseIdIn(List<UUID> exerciseIds);
}
