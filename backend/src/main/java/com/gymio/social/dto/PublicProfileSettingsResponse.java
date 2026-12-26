package com.gymio.social.dto;

import com.gymio.social.PostVisibility;

public record PublicProfileSettingsResponse(
        boolean publicProfile,
        boolean showSessions,
        boolean showRecords,
        boolean showMuscles,
        boolean shareSessionsByDefault,
        PostVisibility defaultPostVisibility) {}
