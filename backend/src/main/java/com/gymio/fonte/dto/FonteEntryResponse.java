package com.gymio.fonte.dto;

import com.gymio.fonte.FonteEntry;
import com.gymio.fonte.FonteSource;
import java.time.Instant;
import java.util.UUID;

/** One Fonte gain in the data export (GYM-215). */
public record FonteEntryResponse(FonteSource source, UUID sourceId, int amount, Instant earnedAt) {

    public static FonteEntryResponse from(FonteEntry entry) {
        return new FonteEntryResponse(entry.getSourceType(), entry.getSourceId(), entry.getAmount(), entry.getCreatedAt());
    }
}
