package com.gymio.muscle;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Stable, code-identified muscle reference data. Never expose a translated
 * name as an identifier (Besoin.txt section 4) — {@code code} is the only
 * stable identifier, resolved to a display name via {@link MuscleTranslation}.
 */
@Entity
@Table(name = "muscles")
public class Muscle {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(nullable = false, unique = true)
    private String code;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_muscle_id")
    private Muscle parentMuscle;

    @Column(name = "front_position_x")
    private BigDecimal frontPositionX;

    @Column(name = "front_position_y")
    private BigDecimal frontPositionY;

    @Column(name = "back_position_x")
    private BigDecimal backPositionX;

    @Column(name = "back_position_y")
    private BigDecimal backPositionY;

    public UUID getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public Muscle getParentMuscle() {
        return parentMuscle;
    }

    public void setParentMuscle(Muscle parentMuscle) {
        this.parentMuscle = parentMuscle;
    }

    public BigDecimal getFrontPositionX() {
        return frontPositionX;
    }

    public void setFrontPositionX(BigDecimal frontPositionX) {
        this.frontPositionX = frontPositionX;
    }

    public BigDecimal getFrontPositionY() {
        return frontPositionY;
    }

    public void setFrontPositionY(BigDecimal frontPositionY) {
        this.frontPositionY = frontPositionY;
    }

    public BigDecimal getBackPositionX() {
        return backPositionX;
    }

    public void setBackPositionX(BigDecimal backPositionX) {
        this.backPositionX = backPositionX;
    }

    public BigDecimal getBackPositionY() {
        return backPositionY;
    }

    public void setBackPositionY(BigDecimal backPositionY) {
        this.backPositionY = backPositionY;
    }
}
