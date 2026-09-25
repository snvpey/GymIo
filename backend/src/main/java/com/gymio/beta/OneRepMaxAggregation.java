package com.gymio.beta;

import com.gymio.performance.OneRepMaxEstimator;
import com.gymio.session.SessionExercise;
import com.gymio.session.SetRepository;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Shared "best estimated 1RM per user" computation, reused by both BETA services. */
final class OneRepMaxAggregation {

    private OneRepMaxAggregation() {}

    static Map<UUID, BigDecimal> bestPerUser(
            List<SessionExercise> slots, SetRepository setRepository, OneRepMaxEstimator oneRepMaxEstimator) {
        Map<UUID, BigDecimal> best = new HashMap<>();
        for (SessionExercise slot : slots) {
            UUID userId = slot.getSession().getUser().getId();
            for (com.gymio.session.Set set : setRepository.findBySessionExerciseIdOrderByOrderIndex(slot.getId())) {
                if (set.getRepetitions() == null) {
                    continue;
                }
                BigDecimal load = set.getEstimatedTotalLoadKg() != null ? set.getEstimatedTotalLoadKg() : set.getExternalLoadKg();
                BigDecimal oneRepMax = oneRepMaxEstimator.estimate(load, set.getRepetitions());
                if (oneRepMax == null) {
                    continue;
                }
                best.merge(userId, oneRepMax, BigDecimal::max);
            }
        }
        return best;
    }
}
