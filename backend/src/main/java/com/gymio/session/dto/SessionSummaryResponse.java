package com.gymio.session.dto;

import com.gymio.common.enums.SessionStatus;
import java.time.Instant;
import java.util.UUID;

public record SessionSummaryResponse(
        UUID id, UUID workoutId, String workoutName, SessionStatus status, Instant startedAt, Instant endedAt) {}
