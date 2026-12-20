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
 * History of the follows (GYM-214): one row each time {@code followerId} starts following
 * {@code followedId} (follow accepted) or stops (unfollow, follower removed, block). Only used to
 * show how the followers and follows changed over the last days. The rows follow the deletion of
 * either account, like {@link Follow}.
 */
@Entity
@Table(name = "follow_events")
public class FollowEvent {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "follower_id", nullable = false)
    private UUID followerId;

    @Column(name = "followed_id", nullable = false)
    private UUID followedId;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 20)
    private FollowEventType type;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    protected FollowEvent() {}

    public FollowEvent(UUID followerId, UUID followedId, FollowEventType type) {
        this.followerId = followerId;
        this.followedId = followedId;
        this.type = type;
    }

    @PrePersist
    void onCreate() {
        if (occurredAt == null) {
            occurredAt = Instant.now();
        }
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

    public FollowEventType getType() {
        return type;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
