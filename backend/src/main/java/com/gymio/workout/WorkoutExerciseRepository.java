package com.gymio.workout;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkoutExerciseRepository extends JpaRepository<WorkoutExercise, UUID> {

    List<WorkoutExercise> findByWorkoutIdOrderByOrderIndex(UUID workoutId);

    void deleteByWorkoutId(UUID workoutId);
}
