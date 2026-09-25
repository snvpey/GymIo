package com.gymio.user;

import com.gymio.common.enums.ThemeModePreference;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Theme/personalization preferences (Besoin.txt sections 82-86). One row per user. */
@Entity
@Table(name = "user_preferences")
public class UserPreference {

    @Id
    @GeneratedValue
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(name = "theme_mode", nullable = false)
    private ThemeModePreference themeMode = ThemeModePreference.AUTOMATIC;

    @Column(name = "accent_color")
    private String accentColor;

    @Column(name = "background_id")
    private String backgroundId;

    @Column(name = "beta_features_enabled", nullable = false)
    private boolean betaFeaturesEnabled = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void onSave() {
        updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public ThemeModePreference getThemeMode() {
        return themeMode;
    }

    public void setThemeMode(ThemeModePreference themeMode) {
        this.themeMode = themeMode;
    }

    public String getAccentColor() {
        return accentColor;
    }

    public void setAccentColor(String accentColor) {
        this.accentColor = accentColor;
    }

    public String getBackgroundId() {
        return backgroundId;
    }

    public void setBackgroundId(String backgroundId) {
        this.backgroundId = backgroundId;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public boolean isBetaFeaturesEnabled() {
        return betaFeaturesEnabled;
    }

    public void setBetaFeaturesEnabled(boolean betaFeaturesEnabled) {
        this.betaFeaturesEnabled = betaFeaturesEnabled;
    }
}
