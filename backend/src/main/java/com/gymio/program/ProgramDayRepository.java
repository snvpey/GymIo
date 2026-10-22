package com.gymio.program;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProgramDayRepository extends JpaRepository<ProgramDay, UUID> {

    List<ProgramDay> findByProgramIdOrderByDayIndex(UUID programId);

    long countByProgramId(UUID programId);

    @Modifying
    @Query("DELETE FROM ProgramDay d WHERE d.program.id = :programId")
    void deleteByProgramId(@Param("programId") UUID programId);
}
