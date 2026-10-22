package com.gymio.statistics;

import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.session.CalorieEstimator;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.statistics.dto.CalorieStatisticsResponse;
import com.gymio.statistics.dto.CalorieStatisticsResponse.DailyCalories;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Calories estimées sur une période (Besoin.txt section 28, KAN-62). Comme les autres agrégats
 * de l'onglet Performance : seules les séances {@code COMPLETED} comptent (une séance exclue des
 * statistiques ou annulée ne compte pas), jours découpés en UTC comme le calendrier d'activité.
 * Recalculé à la volée à partir des séries réelles, rien n'est matérialisé.
 */
@Service
public class CalorieStatisticsService {

    /** Période maximale acceptée, pour garder une réponse rapide (une année bissextile). */
    static final long MAX_PERIOD_DAYS = 366;

    private final SetRepository setRepository;
    private final WorkoutSessionRepository workoutSessionRepository;

    public CalorieStatisticsService(SetRepository setRepository, WorkoutSessionRepository workoutSessionRepository) {
        this.setRepository = setRepository;
        this.workoutSessionRepository = workoutSessionRepository;
    }

    /**
     * @param from premier jour inclus (UTC)
     * @param to dernier jour inclus (UTC)
     */
    @Transactional(readOnly = true)
    public CalorieStatisticsResponse getCalories(UUID userId, LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from) || ChronoUnit.DAYS.between(from, to) + 1 > MAX_PERIOD_DAYS) {
            throw new BusinessRuleException("statistics.invalid-period", "Invalid period");
        }
        Instant start = from.atStartOfDay(ZoneOffset.UTC).toInstant();
        // Bornes inclusives (Between) : on s'arrête à la dernière milliseconde du jour {@code to}.
        Instant end = to.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().minusMillis(1);

        int sessionsCount = workoutSessionRepository
                .findByUserIdAndStatusAndStartedAtBetween(userId, SessionStatus.COMPLETED, start, end)
                .size();

        Map<LocalDate, List<BigDecimal>> estimatesByDay = new TreeMap<>();
        for (Set set : setRepository
                .findBySessionExercise_Session_UserIdAndSessionExercise_Session_StatusAndSessionExercise_Session_StartedAtBetween(
                        userId, SessionStatus.COMPLETED, start, end)) {
            BigDecimal estimate = CalorieEstimator.estimate(set);
            if (estimate == null) {
                continue;
            }
            LocalDate day = set.getSessionExercise().getSession().getStartedAt().atZone(ZoneOffset.UTC).toLocalDate();
            estimatesByDay.computeIfAbsent(day, d -> new ArrayList<>()).add(estimate);
        }

        List<DailyCalories> days = estimatesByDay.entrySet().stream()
                .map(entry -> new DailyCalories(entry.getKey(), CalorieEstimator.sum(entry.getValue())))
                .toList();
        BigDecimal total = CalorieEstimator.sum(days.stream().map(DailyCalories::estimatedCalories).toList());

        return new CalorieStatisticsResponse(from, to, sessionsCount, total, days);
    }
}
