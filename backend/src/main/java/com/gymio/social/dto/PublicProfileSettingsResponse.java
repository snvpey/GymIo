package com.gymio.social.dto;

public record PublicProfileSettingsResponse(
        boolean publicProfile,
        boolean showSessions,
        boolean showRecords,
        boolean showMuscles,
        boolean shareSessionsByDefault) {}
