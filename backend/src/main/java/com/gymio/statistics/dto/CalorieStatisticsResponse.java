package com.gymio.statistics.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Calories estimées sur une période (Besoin.txt section 28, KAN-62). Toujours une estimation :
 * {@code estimatedCalories} vaut {@code null} si aucune série de la période n'est estimable.
 *
 * @param sessionsCount séances terminées démarrées dans la période
 * @param days un élément par jour (UTC) qui a au moins une série estimable, du plus ancien au plus récent
 */
public record CalorieStatisticsResponse(
        LocalDate from, LocalDate to, int sessionsCount, BigDecimal estimatedCalories, List<DailyCalories> days) {

    public record DailyCalories(LocalDate date, BigDecimal estimatedCalories) {}
}
