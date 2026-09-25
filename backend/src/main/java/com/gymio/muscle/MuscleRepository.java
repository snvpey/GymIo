package com.gymio.muscle;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MuscleRepository extends JpaRepository<Muscle, UUID> {

    Optional<Muscle> findByCode(String code);
}
