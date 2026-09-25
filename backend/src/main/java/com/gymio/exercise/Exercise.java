package com.gymio.exercise;

import com.gymio.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * A system or user-created exercise. {@code code} is always set (even for
 * user-created exercises, via a generated slug) so every reference elsewhere
 * can rely on a stable, non-null identifier.
 */
@Entity
@Table(name = "exercises")
public class Exercise {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(nullable = false, unique = true)
    private String code;

    @Column(name = "is_system_exercise", nullable = false)
    private boolean systemExercise;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_user_id")
    private User ownerUser;

    @Column(name = "movement_type")
    private String movementType;

    @Column(name = "estimated_calories_per_minute")
    private BigDecimal estimatedCaloriesPerMinute;

    @Column(columnDefinition = "text")
    private String instructions;

    // Third-party copyrighted media (see 018-exercise-media.yaml) - a 180x180 thumbnail/GIF
    // redistributed from hasaneyldrm/exercises-dataset under Gym visual's permission terms, which
    // require the resolution to stay untouched and the attribution to be shown wherever the media
    // appears. NULL for exercises with no such media (the 11 hand-seeded ones, user-created ones).
    @Column(name = "photo_url", columnDefinition = "text")
    private String photoUrl;

    @Column(name = "video_url", columnDefinition = "text")
    private String videoUrl;

    @Column(name = "media_attribution")
    private String mediaAttribution;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public boolean isSystemExercise() {
        return systemExercise;
    }

    public void setSystemExercise(boolean systemExercise) {
        this.systemExercise = systemExercise;
    }

    public User getOwnerUser() {
        return ownerUser;
    }

    public void setOwnerUser(User ownerUser) {
        this.ownerUser = ownerUser;
    }

    public String getMovementType() {
        return movementType;
    }

    public void setMovementType(String movementType) {
        this.movementType = movementType;
    }

    public BigDecimal getEstimatedCaloriesPerMinute() {
        return estimatedCaloriesPerMinute;
    }

    public void setEstimatedCaloriesPerMinute(BigDecimal estimatedCaloriesPerMinute) {
        this.estimatedCaloriesPerMinute = estimatedCaloriesPerMinute;
    }

    public String getInstructions() {
        return instructions;
    }

    public void setInstructions(String instructions) {
        this.instructions = instructions;
    }

    public String getPhotoUrl() {
        return photoUrl;
    }

    public void setPhotoUrl(String photoUrl) {
        this.photoUrl = photoUrl;
    }

    public String getVideoUrl() {
        return videoUrl;
    }

    public void setVideoUrl(String videoUrl) {
        this.videoUrl = videoUrl;
    }

    public String getMediaAttribution() {
        return mediaAttribution;
    }

    public void setMediaAttribution(String mediaAttribution) {
        this.mediaAttribution = mediaAttribution;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
