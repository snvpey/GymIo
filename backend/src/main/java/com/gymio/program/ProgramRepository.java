package com.gymio.program;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProgramRepository extends JpaRepository<Program, UUID> {

    List<Program> findByOwnerUserIdOrderByCreatedAtDesc(UUID ownerUserId);

    Optional<Program> findByIdAndOwnerUserId(UUID id, UUID ownerUserId);
}
