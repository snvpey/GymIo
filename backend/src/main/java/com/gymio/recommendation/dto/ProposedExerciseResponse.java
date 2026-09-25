package com.gymio.recommendation.dto;

import java.util.UUID;

public record ProposedExerciseResponse(UUID exerciseId, String code, String name, String movementType, int score) {}
