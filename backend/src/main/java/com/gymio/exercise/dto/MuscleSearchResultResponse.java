package com.gymio.exercise.dto;

import java.util.function.UnaryOperator;

/** {@code matchTier} is 1 (exact) to 5 (loosest) — see {@code MuscleMatchRanking} for the exact rule. */
public record MuscleSearchResultResponse(ExerciseSummaryResponse exercise, int matchTier) {

    /** Copy with the exercise's media URLs mapped, used to sign user media (KAN-107). */
    public MuscleSearchResultResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new MuscleSearchResultResponse(exercise.withMediaUrls(mapper), matchTier);
    }
}
