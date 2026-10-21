package com.gymio.privacy.dto;

import com.gymio.constraint.BodyArea;
import com.gymio.session.dto.SessionSummaryResponse;
import com.gymio.user.dto.BodyMeasurementResponse;
import com.gymio.user.dto.UserProfileResponse;
import com.gymio.workout.dto.WorkoutSummaryResponse;
import java.time.Instant;
import java.util.List;

public record DataExportResponse(
        UserProfileResponse profile,
        List<BodyMeasurementResponse> bodyMeasurements,
        List<BodyArea> physicalConstraints,
        List<WorkoutSummaryResponse> workouts,
        List<SessionSummaryResponse> sessions,
        List<ConsentResponse> consents,
        Instant exportedAt) {}
