package com.gymio.statistics;

import com.gymio.common.enums.MuscleRole;
import com.gymio.exercise.ExerciseMuscle;
import com.gymio.exercise.ExerciseMuscleRepository;
import com.gymio.muscle.MuscleTranslationRepository;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.statistics.dto.MuscleStatisticsResponse;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Muscular analysis (Besoin.txt section 35). PRIMARY/SECONDARY weighting is centralized here
 * rather than duplicated per caller, as required by the spec ("la pondération doit être
 * centralisée dans le backend"). Only session exercises with at least one real {@link Set} are
 * counted — a planned-but-unperformed exercise never contributes (sections 16/77).
 */
@Service
public class StatisticsService {

    private static final BigDecimal PRIMARY_WEIGHT = BigDecimal.ONE;
    private static final BigDecimal SECONDARY_WEIGHT = new BigDecimal("0.5");
    private static final String LOCALE = "fr-FR";

    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final ExerciseMuscleRepository exerciseMuscleRepository;
    private final MuscleTranslationRepository muscleTranslationRepository;

    public StatisticsService(
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            ExerciseMuscleRepository exerciseMuscleRepository,
            MuscleTranslationRepository muscleTranslationRepository) {
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.exerciseMuscleRepository = exerciseMuscleRepository;
        this.muscleTranslationRepository = muscleTranslationRepository;
    }

    @Transactional(readOnly = true)
    public List<MuscleStatisticsResponse> getMuscleStatistics(UUID userId) {
        return getMuscleStatistics(userId, null);
    }

    /**
     * @param since when non-null, only sessions started at or after this instant are counted
     *     (Besoin.txt: "analyse musculaire ... ces 30 derniers jours" on the Évolution tab) — the
     *     no-arg overload above keeps the existing all-time behavior for other callers.
     */
    @Transactional(readOnly = true)
    public List<MuscleStatisticsResponse> getMuscleStatistics(UUID userId, Instant since) {
        Map<String, MutableAccumulator> byMuscle = new HashMap<>();
        Map<UUID, List<ExerciseMuscle>> musclesByExercise = new HashMap<>();

        Map<String, String> muscleNames = muscleTranslationRepository.findByLocale(LOCALE).stream()
                .collect(java.util.stream.Collectors.toMap(t -> t.getMuscle().getCode(), t -> t.getName()));

        for (SessionExercise sessionExercise : sessionExerciseRepository.findBySession_UserId(userId)) {
            if (since != null && sessionExercise.getSession().getStartedAt().isBefore(since)) {
                continue;
            }
            List<Set> sets = setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId());
            if (sets.isEmpty()) {
                continue;
            }

            UUID exerciseId = sessionExercise.getExercise().getId();
            List<ExerciseMuscle> muscles = musclesByExercise.computeIfAbsent(
                    exerciseId, exerciseMuscleRepository::findByExerciseId);

            BigDecimal sessionExerciseVolume = sets.stream()
                    .filter(s -> s.getRepetitions() != null && s.getEstimatedTotalLoadKg() != null)
                    .map(s -> s.getEstimatedTotalLoadKg().multiply(BigDecimal.valueOf(s.getRepetitions())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            for (ExerciseMuscle exerciseMuscle : muscles) {
                String muscleCode = exerciseMuscle.getMuscle().getCode();
                BigDecimal weight = exerciseMuscle.getRole() == MuscleRole.PRIMARY ? PRIMARY_WEIGHT : SECONDARY_WEIGHT;

                MutableAccumulator acc = byMuscle.computeIfAbsent(
                        muscleCode, code -> new MutableAccumulator(muscleNames.getOrDefault(code, code)));
                acc.sessionIds.add(sessionExercise.getSession().getId());
                acc.setsCount += sets.size();
                acc.weightedVolume = acc.weightedVolume.add(sessionExerciseVolume.multiply(weight));
            }
        }

        return byMuscle.entrySet().stream()
                .map(entry -> new MuscleStatisticsResponse(
                        entry.getKey(),
                        entry.getValue().muscleName,
                        entry.getValue().sessionIds.size(),
                        entry.getValue().setsCount,
                        entry.getValue().weightedVolume))
                .sorted(Comparator.comparing(MuscleStatisticsResponse::weightedVolumeKg).reversed())
                .toList();
    }

    private static final class MutableAccumulator {
        final java.util.Set<UUID> sessionIds = new java.util.HashSet<>();
        long setsCount = 0;
        BigDecimal weightedVolume = BigDecimal.ZERO;
        final String muscleName;

        MutableAccumulator(String muscleName) {
            this.muscleName = muscleName;
        }
    }
}
