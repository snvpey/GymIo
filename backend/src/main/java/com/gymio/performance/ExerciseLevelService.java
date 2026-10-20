package com.gymio.performance;

import com.gymio.common.enums.SessionStatus;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseService;
import com.gymio.exercise.ExerciseTranslation;
import com.gymio.exercise.ExerciseTranslationRepository;
import com.gymio.performance.dto.ExerciseLevelResponse;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.user.BodyMeasurement;
import com.gymio.user.BodyMeasurementRepository;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Per-exercise level of the current user (Besoin.txt section 9), computed on read from the
 * recorded sets, never stored. Sets of CANCELLED sessions (abandoned or "excluded from stats")
 * are ignored, like every other statistic.
 */
@Service
public class ExerciseLevelService {

    private static final String LOCALE = "fr-FR";

    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final BodyMeasurementRepository bodyMeasurementRepository;
    private final ExerciseTranslationRepository exerciseTranslationRepository;
    private final ExerciseService exerciseService;
    private final ExerciseLevelCalculator calculator;

    public ExerciseLevelService(
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            BodyMeasurementRepository bodyMeasurementRepository,
            ExerciseTranslationRepository exerciseTranslationRepository,
            ExerciseService exerciseService,
            ExerciseLevelCalculator calculator) {
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.bodyMeasurementRepository = bodyMeasurementRepository;
        this.exerciseTranslationRepository = exerciseTranslationRepository;
        this.exerciseService = exerciseService;
        this.calculator = calculator;
    }

    @Transactional(readOnly = true)
    public ExerciseLevelResponse getLevel(UUID userId, UUID exerciseId) {
        Exercise exercise = exerciseService.getVisibleExercise(userId, exerciseId);
        List<SessionExercise> sessionExercises = countedSessionExercises(
                sessionExerciseRepository.findByExercise_IdAndSession_UserIdOrderBySession_StartedAtDesc(exerciseId, userId));
        Map<UUID, List<Set>> setsBySessionExercise = setsBySessionExercise(sessionExercises);

        String name = exerciseTranslationRepository
                .findByExerciseIdAndLocale(exerciseId, LOCALE)
                .map(ExerciseTranslation::getName)
                .orElse(exercise.getCode());
        return toResponse(exercise, name, sessionExercises, setsBySessionExercise, latestBodyWeightKg(userId));
    }

    /** Level on every exercise the user has at least one counted set for, sorted by name. */
    @Transactional(readOnly = true)
    public List<ExerciseLevelResponse> getLevels(UUID userId) {
        List<SessionExercise> sessionExercises =
                countedSessionExercises(sessionExerciseRepository.findBySession_UserId(userId));
        Map<UUID, List<Set>> setsBySessionExercise = setsBySessionExercise(sessionExercises);

        Map<UUID, Exercise> exercises = new LinkedHashMap<>();
        Map<UUID, List<SessionExercise>> sessionExercisesByExercise = new LinkedHashMap<>();
        for (SessionExercise sessionExercise : sessionExercises) {
            if (!setsBySessionExercise.containsKey(sessionExercise.getId())) {
                continue;
            }
            Exercise exercise = sessionExercise.getExercise();
            exercises.putIfAbsent(exercise.getId(), exercise);
            sessionExercisesByExercise
                    .computeIfAbsent(exercise.getId(), id -> new ArrayList<>())
                    .add(sessionExercise);
        }
        if (exercises.isEmpty()) {
            return List.of();
        }

        Map<String, String> names = exerciseTranslationRepository.findByLocale(LOCALE).stream()
                .collect(Collectors.toMap(t -> t.getExercise().getCode(), ExerciseTranslation::getName, (a, b) -> a));
        BigDecimal bodyWeightKg = latestBodyWeightKg(userId);

        return exercises.values().stream()
                .map(exercise -> toResponse(
                        exercise,
                        names.getOrDefault(exercise.getCode(), exercise.getCode()),
                        sessionExercisesByExercise.get(exercise.getId()),
                        setsBySessionExercise,
                        bodyWeightKg))
                .sorted(Comparator.comparing(ExerciseLevelResponse::exerciseName))
                .toList();
    }

    private ExerciseLevelResponse toResponse(
            Exercise exercise,
            String exerciseName,
            List<SessionExercise> sessionExercises,
            Map<UUID, List<Set>> setsBySessionExercise,
            BigDecimal bodyWeightKg) {
        List<Set> sets = new ArrayList<>();
        java.util.Set<UUID> sessionIds = new HashSet<>();
        for (SessionExercise sessionExercise : sessionExercises) {
            List<Set> exerciseSets = setsBySessionExercise.getOrDefault(sessionExercise.getId(), List.of());
            if (!exerciseSets.isEmpty()) {
                sets.addAll(exerciseSets);
                sessionIds.add(sessionExercise.getSession().getId());
            }
        }
        ExerciseLevelResult result = calculator.calculate(exercise.getCode(), sets, bodyWeightKg);
        return new ExerciseLevelResponse(
                exercise.getId(),
                exercise.getCode(),
                exerciseName,
                result.level(),
                result.basis(),
                result.value(),
                result.nextLevelThreshold(),
                sessionIds.size(),
                result.unavailableReason());
    }

    private List<SessionExercise> countedSessionExercises(List<SessionExercise> sessionExercises) {
        return sessionExercises.stream()
                .filter(se -> se.getSession().getStatus() != SessionStatus.CANCELLED)
                .toList();
    }

    private Map<UUID, List<Set>> setsBySessionExercise(List<SessionExercise> sessionExercises) {
        if (sessionExercises.isEmpty()) {
            return Map.of();
        }
        List<UUID> ids = sessionExercises.stream().map(SessionExercise::getId).toList();
        return setRepository.findBySessionExerciseIdIn(ids).stream()
                .collect(Collectors.groupingBy(s -> s.getSessionExercise().getId()));
    }

    private BigDecimal latestBodyWeightKg(UUID userId) {
        return bodyMeasurementRepository
                .findFirstByUserIdAndWeightKgIsNotNullOrderByMeasuredAtDesc(userId)
                .map(BodyMeasurement::getWeightKg)
                .orElse(null);
    }
}
