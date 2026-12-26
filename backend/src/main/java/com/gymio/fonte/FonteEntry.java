package com.gymio.fonte;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** One line of the Fonte journal (GYM-215): what a session or a post earned, once per source. */
@Entity
@Table(name = "fonte_entries")
public class FonteEntry {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "source_type", nullable = false, length = 10)
    private FonteSource sourceType;

    @Column(name = "source_id", nullable = false)
    private UUID sourceId;

    @Column(name = "amount", nullable = false)
    private int amount;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected FonteEntry() {}

    public FonteEntry(UUID userId, FonteSource sourceType, UUID sourceId, int amount, Instant createdAt) {
        this.userId = userId;
        this.sourceType = sourceType;
        this.sourceId = sourceId;
        this.amount = amount;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public FonteSource getSourceType() {
        return sourceType;
    }

    public UUID getSourceId() {
        return sourceId;
    }

    public int getAmount() {
        return amount;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
