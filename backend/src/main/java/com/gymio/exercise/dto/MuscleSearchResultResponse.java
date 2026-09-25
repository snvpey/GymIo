package com.gymio.exercise.dto;

/** {@code matchTier} is 1 (exact) to 5 (loosest) — see {@code MuscleMatchRanking} for the exact rule. */
public record MuscleSearchResultResponse(ExerciseSummaryResponse exercise, int matchTier) {}
