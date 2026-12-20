package com.gymio.social;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** {@code reporterId} reported the profile of {@code reportedId} (GYM-210), one report per pair. */
@Entity
@Table(name = "profile_reports")
public class ProfileReport {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "reported_id", nullable = false)
    private UUID reportedId;

    @Column(name = "reporter_id", nullable = false)
    private UUID reporterId;

    @Column(name = "reason", length = 500)
    private String reason;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected ProfileReport() {}

    public ProfileReport(UUID reportedId, UUID reporterId, String reason) {
        this.reportedId = reportedId;
        this.reporterId = reporterId;
        this.reason = reason;
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getReportedId() {
        return reportedId;
    }

    public UUID getReporterId() {
        return reporterId;
    }

    public String getReason() {
        return reason;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
