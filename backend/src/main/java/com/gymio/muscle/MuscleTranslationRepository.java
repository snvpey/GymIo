package com.gymio.muscle;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MuscleTranslationRepository extends JpaRepository<MuscleTranslation, UUID> {

    List<MuscleTranslation> findByLocale(String locale);
}
