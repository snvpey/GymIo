package com.gymio.session;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * A single, really-performed set. Fields not applicable to the exercise's
 * measurement profile must stay {@code NULL} — never {@code 0}, which means
 * something different (Besoin.txt sections 18/76). That validation belongs
 * to the service layer of a later étape; this entity only maps nullable
 * columns.
 */
@Entity
@Table(name = "sets")
public class Set {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "session_exercise_id", nullable = false)
    private SessionExercise sessionExercise;

    @Column(name = "order_index", nullable = false)
    private int orderIndex;

    @Column(name = "performed_at", nullable = false)
    private Instant performedAt;

    @Column
    private Integer repetitions;

    @Column(name = "duration_seconds")
    private Integer durationSeconds;

    @Column(name = "external_load_kg")
    private BigDecimal externalLoadKg;

    @Column(name = "body_weight_at_set_kg")
    private BigDecimal bodyWeightAtSetKg;

    @Column(name = "estimated_total_load_kg")
    private BigDecimal estimatedTotalLoadKg;

    @Column(columnDefinition = "text")
    private String notes;

    /**
     * Identifiant généré par l'app au moment de la saisie (KAN-60). Il rend la création
     * idempotente : une série rejouée par la file hors ligne après une réponse perdue renvoie la
     * série déjà créée au lieu d'en créer une deuxième. {@code NULL} pour les séries créées
     * avant KAN-60 ou par un client qui ne l'envoie pas.
     */
    @Column(name = "client_request_id")
    private UUID clientRequestId;

    public UUID getId() {
        return id;
    }

    public SessionExercise getSessionExercise() {
        return sessionExercise;
    }

    public void setSessionExercise(SessionExercise sessionExercise) {
        this.sessionExercise = sessionExercise;
    }

    public int getOrderIndex() {
        return orderIndex;
    }

    public void setOrderIndex(int orderIndex) {
        this.orderIndex = orderIndex;
    }

    public Instant getPerformedAt() {
        return performedAt;
    }

    public void setPerformedAt(Instant performedAt) {
        this.performedAt = performedAt;
    }

    public Integer getRepetitions() {
        return repetitions;
    }

    public void setRepetitions(Integer repetitions) {
        this.repetitions = repetitions;
    }

    public Integer getDurationSeconds() {
        return durationSeconds;
    }

    public void setDurationSeconds(Integer durationSeconds) {
        this.durationSeconds = durationSeconds;
    }

    public BigDecimal getExternalLoadKg() {
        return externalLoadKg;
    }

    public void setExternalLoadKg(BigDecimal externalLoadKg) {
        this.externalLoadKg = externalLoadKg;
    }

    public BigDecimal getBodyWeightAtSetKg() {
        return bodyWeightAtSetKg;
    }

    public void setBodyWeightAtSetKg(BigDecimal bodyWeightAtSetKg) {
        this.bodyWeightAtSetKg = bodyWeightAtSetKg;
    }

    public BigDecimal getEstimatedTotalLoadKg() {
        return estimatedTotalLoadKg;
    }

    public void setEstimatedTotalLoadKg(BigDecimal estimatedTotalLoadKg) {
        this.estimatedTotalLoadKg = estimatedTotalLoadKg;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public UUID getClientRequestId() {
        return clientRequestId;
    }

    public void setClientRequestId(UUID clientRequestId) {
        this.clientRequestId = clientRequestId;
    }
}
