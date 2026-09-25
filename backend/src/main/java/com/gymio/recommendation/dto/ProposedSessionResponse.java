package com.gymio.recommendation.dto;

import java.util.List;

public record ProposedSessionResponse(int sessionIndex, List<ProposedExerciseResponse> exercises) {}
