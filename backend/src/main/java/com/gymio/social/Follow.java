package com.gymio.social;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * {@code followerId} follows {@code followedId} (GYM-166). Plain ids rather than relations: the
 * rows are only ever read through the two ids, and the database cascades the account deletion.
 */
@Entity
@Table(name = "follows")
public class Follow {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "follower_id", nullable = false)
    private UUID followerId;

    @Column(name = "followed_id", nullable = false)
    private UUID followedId;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private FollowStatus status;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "accepted_at")
    private Instant acceptedAt;

    protected Follow() {}

    public Follow(UUID followerId, UUID followedId, FollowStatus status) {
        this.followerId = followerId;
        this.followedId = followedId;
        this.status = status;
        if (status == FollowStatus.ACCEPTED) {
            this.acceptedAt = Instant.now();
        }
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    public void accept() {
        status = FollowStatus.ACCEPTED;
        acceptedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getFollowerId() {
        return followerId;
    }

    public UUID getFollowedId() {
        return followedId;
    }

    public FollowStatus getStatus() {
        return status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getAcceptedAt() {
        return acceptedAt;
    }
}
