package com.gymio.ai.dataset;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.util.UUID;

/**
 * One pseudonymized sample of the AI training dataset. Deliberately holds no reference to
 * operational entities (no User, no WorkoutSession, no Exercise): the dataset is a copy, never a
 * view on operational data, so the two can evolve, be exported or be purged independently.
 */
@Entity
@Table(name = "ai_training_samples")
public class TrainingSample {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "contributor_key", nullable = false, length = 64)
    private String contributorKey;

    @Column(name = "sample_type", nullable = false, length = 50)
    private String sampleType;

    @Column(name = "format_version", nullable = false)
    private int formatVersion;

    @Column(nullable = false, columnDefinition = "text")
    private String payload;

    @Column(name = "collected_on", nullable = false)
    private LocalDate collectedOn;

    public UUID getId() {
        return id;
    }

    public String getContributorKey() {
        return contributorKey;
    }

    public void setContributorKey(String contributorKey) {
        this.contributorKey = contributorKey;
    }

    public String getSampleType() {
        return sampleType;
    }

    public void setSampleType(String sampleType) {
        this.sampleType = sampleType;
    }

    public int getFormatVersion() {
        return formatVersion;
    }

    public void setFormatVersion(int formatVersion) {
        this.formatVersion = formatVersion;
    }

    public String getPayload() {
        return payload;
    }

    public void setPayload(String payload) {
        this.payload = payload;
    }

    public LocalDate getCollectedOn() {
        return collectedOn;
    }

    public void setCollectedOn(LocalDate collectedOn) {
        this.collectedOn = collectedOn;
    }
}
