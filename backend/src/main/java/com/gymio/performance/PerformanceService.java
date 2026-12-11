package com.gymio.performance;

import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseTranslationRepository;
import com.gymio.performance.dto.LastPerformanceResponse;
import com.gymio.performance.dto.PersonalRecordsResponse;
import com.gymio.performance.dto.ProgressionPointResponse;
import com.gymio.performance.dto.ExerciseWithDataResponse;
import com.gymio.performance.dto.TopRecordResponse;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PerformanceService {

    private static final String LOCALE = "fr-FR";

    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final OneRepMaxEstimator oneRepMaxEstimator;
    private final ExerciseTranslationRepository exerciseTranslationRepository;

    public PerformanceService(
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            OneRepMaxEstimator oneRepMaxEstimator,
            ExerciseTranslationRepository exerciseTranslationRepository) {
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.oneRepMaxEstimator = oneRepMaxEstimator;
        this.exerciseTranslationRepository = exerciseTranslationRepository;
    }

    @Transactional(readOnly = true)
    public LastPerformanceResponse getLastPerformance(UUID userId, UUID exerciseId) {
        for (SessionExercise sessionExercise : realizedSessionExercises(userId, exerciseId)) {
            List<Set> sets = setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId());
            if (!sets.isEmpty()) {
                List<LastPerformanceResponse.SetSnapshot> snapshots = sets.stream()
                        .map(s -> new LastPerformanceResponse.SetSnapshot(
                                s.getRepetitions(),
                                s.getDurationSeconds(),
                                s.getExternalLoadKg(),
                                s.getBodyWeightAtSetKg(),
                                s.getEstimatedTotalLoadKg()))
                        .toList();
                return new LastPerformanceResponse(sessionExercise.getSession().getStartedAt(), snapshots);
            }
        }
        return null;
    }

    @Transactional(readOnly = true)
    public PersonalRecordsResponse getRecords(UUID userId, UUID exerciseId) {
        List<Set> allSets = allRealizedSets(userId, exerciseId);

        BigDecimal maxExternalLoad = maxOf(allSets, Set::getExternalLoadKg);
        Integer maxRepetitions = maxOf(allSets, Set::getRepetitions);
        Integer maxDuration = maxOf(allSets, Set::getDurationSeconds);

        BigDecimal maxVolumeExternal = allSets.stream()
                .filter(s -> s.getRepetitions() != null && s.getExternalLoadKg() != null)
                .map(s -> s.getExternalLoadKg().multiply(BigDecimal.valueOf(s.getRepetitions())))
                .max(Comparator.naturalOrder())
                .orElse(null);

        BigDecimal maxVolumeTotal = allSets.stream()
                .filter(s -> s.getRepetitions() != null && s.getEstimatedTotalLoadKg() != null)
                .map(s -> s.getEstimatedTotalLoadKg().multiply(BigDecimal.valueOf(s.getRepetitions())))
                .max(Comparator.naturalOrder())
                .orElse(null);

        BigDecimal maxOneRepMax = allSets.stream()
                .filter(s -> s.getRepetitions() != null)
                .map(s -> oneRepMaxEstimator.estimate(effectiveLoad(s), s.getRepetitions()))
                .filter(java.util.Objects::nonNull)
                .max(Comparator.naturalOrder())
                .orElse(null);

        return new PersonalRecordsResponse(maxExternalLoad, maxRepetitions, maxDuration, maxVolumeExternal, maxVolumeTotal, maxOneRepMax);
    }

    @Transactional(readOnly = true)
    public List<ProgressionPointResponse> getProgression(
            UUID userId, UUID exerciseId, ProgressionMetric metric, ProgressionPeriod period) {
        Instant cutoff = period.cutoff(Instant.now());

        return realizedSessionExercises(userId, exerciseId).stream()
                .filter(se -> !se.getSession().getStartedAt().isBefore(cutoff))
                .map(se -> {
                    List<Set> sets = setRepository.findBySessionExerciseIdOrderByOrderIndex(se.getId());
                    BigDecimal value = aggregate(sets, metric);
                    return value == null ? null : new ProgressionPointResponse(se.getSession().getStartedAt(), value);
                })
                .filter(java.util.Objects::nonNull)
                .sorted(Comparator.comparing(ProgressionPointResponse::sessionStartedAt))
                .toList();
    }

    /**
     * Cross-exercise personal-records leaderboard ("The Vault"). Ranked by estimated 1RM, the
     * only metric comparable across different exercises (Besoin.txt section 33) — an exercise
     * with no weighted-reps sets simply never produces an entry. Mirrors {@link
     * com.gymio.statistics.StatisticsService}'s realized-only filter (a session exercise with no
     * real {@link Set} never contributes) and translation-map pattern.
     */
    @Transactional(readOnly = true)
    public List<TopRecordResponse> getTopRecords(UUID userId, int limit) {
        return topRecords(userId, limit, this::effectiveLoad);
    }

    /**
     * Records shown on a public profile (GYM-165). Same ranking as {@link #getTopRecords}, but
     * only from the external load of sets that carry no body weight: a 1RM computed with the body
     * weight would let anyone work the weight back out, and the weight is never public.
     */
    @Transactional(readOnly = true)
    public List<TopRecordResponse> getPublicTopRecords(UUID userId, int limit) {
        return topRecords(userId, limit, PerformanceService::publicLoad);
    }

    static BigDecimal publicLoad(Set set) {
        if (set.getBodyWeightAtSetKg() != null) {
            return null;
        }
        BigDecimal external = set.getExternalLoadKg();
        return external != null && external.signum() > 0 ? external : null;
    }

    /**
     * Exercises of {@code session} whose public record (same rule as {@link #getPublicTopRecords})
     * beats every earlier session of the user, for the activity feed (GYM-167). A first ever
     * performance is not counted as a record broken: there was nothing to beat.
     */
    @Transactional(readOnly = true)
    public List<UUID> publicRecordsBrokenIn(UUID userId, UUID sessionId, Instant sessionStartedAt) {
        List<UUID> broken = new java.util.ArrayList<>();
        for (SessionExercise sessionExercise : sessionExerciseRepository.findBySessionIdOrderByOrderIndex(sessionId)) {
            UUID exerciseId = sessionExercise.getExercise().getId();
            if (broken.contains(exerciseId)) {
                continue;
            }
            BigDecimal best = bestPublicOneRepMax(setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId()));
            if (best == null) {
                continue;
            }
            BigDecimal previous = null;
            for (SessionExercise earlier : realizedSessionExercises(userId, exerciseId)) {
                if (!earlier.getSession().getStartedAt().isBefore(sessionStartedAt)) {
                    continue;
                }
                BigDecimal value =
                        bestPublicOneRepMax(setRepository.findBySessionExerciseIdOrderByOrderIndex(earlier.getId()));
                if (value != null && (previous == null || value.compareTo(previous) > 0)) {
                    previous = value;
                }
            }
            if (previous != null && best.compareTo(previous) > 0) {
                broken.add(exerciseId);
            }
        }
        return broken;
    }

    private BigDecimal bestPublicOneRepMax(List<Set> sets) {
        BigDecimal best = null;
        for (Set set : sets) {
            if (set.getRepetitions() == null) {
                continue;
            }
            BigDecimal value = oneRepMaxEstimator.estimate(publicLoad(set), set.getRepetitions());
            if (value != null && (best == null || value.compareTo(best) > 0)) {
                best = value;
            }
        }
        return best;
    }

    private List<TopRecordResponse> topRecords(
            UUID userId, int limit, java.util.function.Function<Set, BigDecimal> load) {
        Map<String, String> exerciseNames = exerciseTranslationRepository.findByLocale(LOCALE).stream()
                .collect(java.util.stream.Collectors.toMap(
                        t -> t.getExercise().getCode(), t -> t.getName(), (a, b) -> a));

        Map<UUID, BestRecord> bestByExercise = new HashMap<>();

        for (SessionExercise sessionExercise : sessionExerciseRepository.findBySession_UserId(userId)) {
            List<Set> sets = setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId());
            if (sets.isEmpty()) {
                continue;
            }

            Exercise exercise = sessionExercise.getExercise();
            for (Set set : sets) {
                if (set.getRepetitions() == null) {
                    continue;
                }
                BigDecimal setLoad = load.apply(set);
                if (setLoad == null) {
                    continue;
                }
                BigDecimal oneRepMax = oneRepMaxEstimator.estimate(setLoad, set.getRepetitions());
                if (oneRepMax == null) {
                    continue;
                }
                BestRecord current = bestByExercise.get(exercise.getId());
                if (current == null || oneRepMax.compareTo(current.oneRepMaxKg()) > 0) {
                    bestByExercise.put(exercise.getId(), new BestRecord(exercise, oneRepMax, set.getPerformedAt()));
                }
            }
        }

        return bestByExercise.values().stream()
                .sorted(Comparator.comparing(BestRecord::oneRepMaxKg).reversed())
                .limit(limit)
                .map(r -> new TopRecordResponse(
                        r.exercise().getId(),
                        r.exercise().getCode(),
                        exerciseNames.getOrDefault(r.exercise().getCode(), r.exercise().getCode()),
                        r.oneRepMaxKg(),
                        r.achievedAt()))
                .toList();
    }

    /**
     * Exercises the user already has at least one recorded set for, sorted by name — backs the
     * Évolution tab's exercise picker (Besoin.txt: never offer an exercise whose chart would be
     * empty). Unlike {@link #getTopRecords}, this has no weighted-reps/1RM requirement — a
     * bodyweight-only exercise with logged reps still counts as "has data".
     */
    @Transactional(readOnly = true)
    public List<ExerciseWithDataResponse> getExercisesWithData(UUID userId) {
        Map<String, String> exerciseNames = exerciseTranslationRepository.findByLocale(LOCALE).stream()
                .collect(java.util.stream.Collectors.toMap(
                        t -> t.getExercise().getCode(), t -> t.getName(), (a, b) -> a));

        Map<UUID, Exercise> exercisesWithData = new HashMap<>();
        for (SessionExercise sessionExercise : sessionExerciseRepository.findBySession_UserId(userId)) {
            if (exercisesWithData.containsKey(sessionExercise.getExercise().getId())) {
                continue;
            }
            List<Set> sets = setRepository.findBySessionExerciseIdOrderByOrderIndex(sessionExercise.getId());
            if (!sets.isEmpty()) {
                exercisesWithData.put(sessionExercise.getExercise().getId(), sessionExercise.getExercise());
            }
        }

        return exercisesWithData.values().stream()
                .map(exercise -> new ExerciseWithDataResponse(
                        exercise.getId(),
                        exercise.getCode(),
                        exerciseNames.getOrDefault(exercise.getCode(), exercise.getCode())))
                .sorted(Comparator.comparing(ExerciseWithDataResponse::exerciseName))
                .toList();
    }

    private record BestRecord(Exercise exercise, BigDecimal oneRepMaxKg, Instant achievedAt) {}

    private BigDecimal aggregate(List<Set> sets, ProgressionMetric metric) {
        return switch (metric) {
            case MAX_EXTERNAL_LOAD_KG -> maxOf(sets, Set::getExternalLoadKg);
            case MAX_REPETITIONS -> {
                Integer max = maxOf(sets, Set::getRepetitions);
                yield max == null ? null : BigDecimal.valueOf(max);
            }
            case MAX_DURATION_SECONDS -> {
                Integer max = maxOf(sets, Set::getDurationSeconds);
                yield max == null ? null : BigDecimal.valueOf(max);
            }
            case VOLUME_EXTERNAL_LOAD_KG -> sumVolume(sets, Set::getExternalLoadKg);
            case VOLUME_TOTAL_ESTIMATED_KG -> sumVolume(sets, Set::getEstimatedTotalLoadKg);
            case ESTIMATED_ONE_REP_MAX_KG -> sets.stream()
                    .filter(s -> s.getRepetitions() != null)
                    .map(s -> oneRepMaxEstimator.estimate(effectiveLoad(s), s.getRepetitions()))
                    .filter(java.util.Objects::nonNull)
                    .max(Comparator.naturalOrder())
                    .orElse(null);
        };
    }

    private BigDecimal sumVolume(List<Set> sets, java.util.function.Function<Set, BigDecimal> loadFn) {
        BigDecimal total = sets.stream()
                .filter(s -> s.getRepetitions() != null && loadFn.apply(s) != null)
                .map(s -> loadFn.apply(s).multiply(BigDecimal.valueOf(s.getRepetitions())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return total.signum() == 0 ? null : total;
    }

    private BigDecimal effectiveLoad(Set set) {
        return set.getEstimatedTotalLoadKg() != null ? set.getEstimatedTotalLoadKg() : set.getExternalLoadKg();
    }

    private <T extends Comparable<T>> T maxOf(List<Set> sets, java.util.function.Function<Set, T> extractor) {
        return sets.stream().map(extractor).filter(java.util.Objects::nonNull).max(Comparator.naturalOrder()).orElse(null);
    }

    private List<SessionExercise> realizedSessionExercises(UUID userId, UUID exerciseId) {
        return sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(exerciseId, userId);
    }

    private List<Set> allRealizedSets(UUID userId, UUID exerciseId) {
        return realizedSessionExercises(userId, exerciseId).stream()
                .flatMap(se -> setRepository.findBySessionExerciseIdOrderByOrderIndex(se.getId()).stream())
                .toList();
    }
}
