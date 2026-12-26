package com.gymio.fonte;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FonteEntryRepository extends JpaRepository<FonteEntry, UUID> {

    @Query("select coalesce(sum(e.amount), 0) from FonteEntry e where e.userId = :userId")
    long sumByUserId(@Param("userId") UUID userId);

    @Query("select coalesce(sum(e.amount), 0) from FonteEntry e where e.userId = :userId and e.createdAt >= :since")
    long sumByUserIdSince(@Param("userId") UUID userId, @Param("since") Instant since);

    boolean existsBySourceTypeAndSourceId(FonteSource sourceType, UUID sourceId);

    Optional<FonteEntry> findByUserIdAndSourceTypeAndSourceId(UUID userId, FonteSource sourceType, UUID sourceId);

    List<FonteEntry> findByUserIdOrderByCreatedAtAsc(UUID userId);

    @Modifying
    @Query("delete from FonteEntry e where e.userId = :userId and e.sourceType = :sourceType and e.sourceId = :sourceId")
    int deleteSource(
            @Param("userId") UUID userId, @Param("sourceType") FonteSource sourceType, @Param("sourceId") UUID sourceId);
}
