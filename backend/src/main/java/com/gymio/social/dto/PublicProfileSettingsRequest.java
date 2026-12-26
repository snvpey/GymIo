package com.gymio.social.dto;

import com.gymio.social.PostVisibility;

import jakarta.validation.constraints.NotNull;

/**
 * What the user chose to make public (GYM-165). Every boolean is required: no implicit default.
 * GYM-231: {@code defaultPostVisibility}, the visibility of a new note or article; null keeps the
 * current one (an older app does not send it).
 */
public record PublicProfileSettingsRequest(
        @NotNull Boolean publicProfile,
        @NotNull Boolean showSessions,
        @NotNull Boolean showRecords,
        @NotNull Boolean showMuscles,
        @NotNull Boolean shareSessionsByDefault,
        PostVisibility defaultPostVisibility) {

    /** The five choices of GYM-165 and GYM-167, the default post visibility left unchanged. */
    public PublicProfileSettingsRequest(
            Boolean publicProfile, Boolean showSessions, Boolean showRecords, Boolean showMuscles, Boolean shareSessionsByDefault) {
        this(publicProfile, showSessions, showRecords, showMuscles, shareSessionsByDefault, null);
    }
}
