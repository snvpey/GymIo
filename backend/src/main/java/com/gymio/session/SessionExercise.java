package com.gymio.session;

import com.gymio.exercise.Exercise;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;

/**
 * An exercise slot within a session — exists even with zero {@link Set}
 * rows, representing "planned but not performed" (Besoin.txt section 16).
 * Does not reference {@code WorkoutExercise} directly: order/targets are
 * snapshotted here at session start so later edits to the Workout template
 * cannot retroactively change past sessions.
 */
@Entity
@Table(name = "session_exercises")
public class SessionExercise {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "session_id", nullable = false)
    private WorkoutSession session;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exercise_id", nullable = false)
    private Exercise exercise;

    @Column(name = "order_index", nullable = false)
    private int orderIndex;

    @Column(name = "planned_rest_seconds")
    private Integer plannedRestSeconds;

    public UUID getId() {
        return id;
    }

    public WorkoutSession getSession() {
        return session;
    }

    public void setSession(WorkoutSession session) {
        this.session = session;
    }

    public Exercise getExercise() {
        return exercise;
    }

    public void setExercise(Exercise exercise) {
        this.exercise = exercise;
    }

    public int getOrderIndex() {
        return orderIndex;
    }

    public void setOrderIndex(int orderIndex) {
        this.orderIndex = orderIndex;
    }

    public Integer getPlannedRestSeconds() {
        return plannedRestSeconds;
    }

    public void setPlannedRestSeconds(Integer plannedRestSeconds) {
        this.plannedRestSeconds = plannedRestSeconds;
    }
}
