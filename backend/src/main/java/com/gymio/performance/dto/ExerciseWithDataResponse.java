package com.gymio.performance.dto;

import java.util.UUID;

/**
 * One exercise the user already has at least one recorded set for — used to filter the
 * Évolution tab's exercise picker to exercises whose chart won't be empty (Besoin.txt: no point
 * proposing an exercise if the graph would be blank).
 */
public record ExerciseWithDataResponse(UUID exerciseId, String exerciseCode, String exerciseName) {}
