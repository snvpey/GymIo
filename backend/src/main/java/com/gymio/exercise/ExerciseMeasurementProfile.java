package com.gymio.exercise;

import com.gymio.common.enums.MeasurementProfile;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;

/** One allowed {@link MeasurementProfile} for an exercise (Besoin.txt section 13). */
@Entity
@Table(name = "exercise_measurement_profiles")
public class ExerciseMeasurementProfile {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exercise_id", nullable = false)
    private Exercise exercise;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MeasurementProfile profile;

    public UUID getId() {
        return id;
    }

    public Exercise getExercise() {
        return exercise;
    }

    public void setExercise(Exercise exercise) {
        this.exercise = exercise;
    }

    public MeasurementProfile getProfile() {
        return profile;
    }

    public void setProfile(MeasurementProfile profile) {
        this.profile = profile;
    }
}
