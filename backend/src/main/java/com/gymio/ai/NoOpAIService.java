package com.gymio.ai;

import java.util.List;
import java.util.UUID;

/** Default {@link AIService} when {@code gymio.ai.enabled} is not {@code true} — always transparent. */
class NoOpAIService implements AIService {

    @Override
    public boolean isAvailable() {
        return false;
    }

    @Override
    public List<UUID> selectPreferredOrder(AIRankingContext context) {
        return context.candidates().stream().map(CandidateSummary::exerciseId).toList();
    }
}
