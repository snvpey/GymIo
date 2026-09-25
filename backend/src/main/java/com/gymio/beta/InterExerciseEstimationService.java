package com.gymio.beta;

import com.gymio.beta.dto.InterExerciseEstimationResponse;
import com.gymio.exercise.ExerciseMuscle;
import com.gymio.exercise.ExerciseMuscleRepository;
import com.gymio.performance.OneRepMaxEstimator;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.SetRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Estimation inter-exercices" BETA (Besoin.txt section 46). Candidate source exercises are ones
 * the user has genuinely performed that share at least one muscle with the target — a deliberately
 * simple proxy for "biomechanically related" rather than modeling machine/amplitude/morphology
 * differences precisely (section 46 flags those as real, but modeling them exactly is out of
 * scope here). For each qualifying source, the transfer ratio (target 1RM / source 1RM) is
 * averaged across every other user who has done both — never fewer than {@value #MIN_SAMPLE_SIZE}.
 * The final answer is the MINIMUM across sources, never the average: a deliberately conservative
 * "estimation minimale réaliste", not an optimistic prediction.
 */
@Service
public class InterExerciseEstimationService {

    private static final int MIN_SAMPLE_SIZE = 3;

    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final ExerciseMuscleRepository exerciseMuscleRepository;
    private final OneRepMaxEstimator oneRepMaxEstimator;
    private final BetaAccessGuard betaAccessGuard;

    public InterExerciseEstimationService(
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            ExerciseMuscleRepository exerciseMuscleRepository,
            OneRepMaxEstimator oneRepMaxEstimator,
            BetaAccessGuard betaAccessGuard) {
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.exerciseMuscleRepository = exerciseMuscleRepository;
        this.oneRepMaxEstimator = oneRepMaxEstimator;
        this.betaAccessGuard = betaAccessGuard;
    }

    @Transactional(readOnly = true)
    public InterExerciseEstimationResponse estimate(UUID userId, UUID targetExerciseId) {
        betaAccessGuard.requireEnabled(userId);

        List<SessionExercise> userSlots = sessionExerciseRepository.findBySession_UserId(userId);
        Set<UUID> candidateSourceIds = userSlots.stream()
                .map(se -> se.getExercise().getId())
                .filter(id -> !id.equals(targetExerciseId))
                .collect(Collectors.toSet());
        if (candidateSourceIds.isEmpty()) {
            return new InterExerciseEstimationResponse(null, 0, false);
        }

        Set<String> targetMuscles = muscleCodesOf(targetExerciseId);
        Map<UUID, BigDecimal> targetByUser =
                OneRepMaxAggregation.bestPerUser(sessionExerciseRepository.findByExercise_Id(targetExerciseId), setRepository, oneRepMaxEstimator);

        List<BigDecimal> estimates = new ArrayList<>();
        for (UUID sourceExerciseId : candidateSourceIds) {
            if (Collections.disjoint(muscleCodesOf(sourceExerciseId), targetMuscles)) {
                continue;
            }

            List<SessionExercise> userSourceSlots =
                    userSlots.stream().filter(se -> se.getExercise().getId().equals(sourceExerciseId)).toList();
            Map<UUID, BigDecimal> userOwnBest = OneRepMaxAggregation.bestPerUser(userSourceSlots, setRepository, oneRepMaxEstimator);
            BigDecimal userSourceOneRepMax = userOwnBest.get(userId);
            if (userSourceOneRepMax == null || userSourceOneRepMax.signum() == 0) {
                continue;
            }

            Map<UUID, BigDecimal> sourceByUser = OneRepMaxAggregation.bestPerUser(
                    sessionExerciseRepository.findByExercise_Id(sourceExerciseId), setRepository, oneRepMaxEstimator);

            List<BigDecimal> ratios = new ArrayList<>();
            for (Map.Entry<UUID, BigDecimal> entry : sourceByUser.entrySet()) {
                if (entry.getKey().equals(userId) || entry.getValue().signum() == 0) {
                    continue;
                }
                BigDecimal otherTarget = targetByUser.get(entry.getKey());
                if (otherTarget != null) {
                    ratios.add(otherTarget.divide(entry.getValue(), 4, RoundingMode.HALF_UP));
                }
            }
            if (ratios.size() < MIN_SAMPLE_SIZE) {
                continue;
            }

            BigDecimal averageRatio = ratios.stream()
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(ratios.size()), 4, RoundingMode.HALF_UP);
            estimates.add(userSourceOneRepMax.multiply(averageRatio).setScale(2, RoundingMode.HALF_UP));
        }

        if (estimates.isEmpty()) {
            return new InterExerciseEstimationResponse(null, 0, false);
        }
        BigDecimal minimum = estimates.stream().min(java.util.Comparator.naturalOrder()).orElseThrow();
        return new InterExerciseEstimationResponse(minimum, estimates.size(), true);
    }

    private Set<String> muscleCodesOf(UUID exerciseId) {
        Set<String> codes = new HashSet<>();
        for (ExerciseMuscle exerciseMuscle : exerciseMuscleRepository.findByExerciseId(exerciseId)) {
            codes.add(exerciseMuscle.getMuscle().getCode());
        }
        return codes;
    }
}
