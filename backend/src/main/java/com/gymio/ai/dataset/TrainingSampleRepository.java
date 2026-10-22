package com.gymio.ai.dataset;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TrainingSampleRepository extends JpaRepository<TrainingSample, UUID> {

    @Modifying
    @Query("delete from TrainingSample s where s.contributorKey = :contributorKey")
    int deleteByContributorKey(@Param("contributorKey") String contributorKey);

    long countByContributorKey(String contributorKey);
}
