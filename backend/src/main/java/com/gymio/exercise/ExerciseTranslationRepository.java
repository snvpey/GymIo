package com.gymio.exercise;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExerciseTranslationRepository extends JpaRepository<ExerciseTranslation, UUID> {

    Optional<ExerciseTranslation> findByExerciseIdAndLocale(UUID exerciseId, String locale);

    List<ExerciseTranslation> findByLocale(String locale);
}
