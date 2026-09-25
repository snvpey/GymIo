package com.gymio.recommendation.dto;

import java.util.List;

public record WorkoutBuilderResponse(List<ProposedSessionResponse> sessions, List<String> warnings) {}
