package com.gymio.social.dto;

import jakarta.validation.constraints.NotNull;

/** What the user chose to make public (GYM-165). Every field is required: no implicit default. */
public record PublicProfileSettingsRequest(
        @NotNull Boolean publicProfile,
        @NotNull Boolean showSessions,
        @NotNull Boolean showRecords,
        @NotNull Boolean showMuscles,
        @NotNull Boolean shareSessionsByDefault) {}
