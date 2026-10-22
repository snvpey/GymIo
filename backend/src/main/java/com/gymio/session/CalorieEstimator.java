package com.gymio.session;

import com.gymio.exercise.Exercise;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collection;
import java.util.Objects;

/**
 * Estimation des calories (Besoin.txt section 28, KAN-62). Seule donnée disponible :
 * {@link Exercise#getEstimatedCaloriesPerMinute()}. Le résultat est toujours une estimation,
 * jamais une mesure : le frontend l'affiche avec le préfixe "≈" et le libellé "estimation".
 *
 * <p>Règle par série :
 *
 * <ul>
 *   <li>série avec durée : {@code kcal/min × durationSeconds / 60} ;
 *   <li>série en répétitions sans durée : temps d'effort estimé à {@value #SECONDS_PER_REPETITION}
 *       secondes par répétition, puis même formule ;
 *   <li>pas de kcal/min sur l'exercice, ou série vide (ni durée ni répétitions) : {@code null}
 *       (règle 76 : pas de valeur inventée ; une série vide ne vaut pas "0 kcal").
 * </ul>
 *
 * <p>Agrégats (exercice, séance, période) : somme des séries qui ont une estimation, {@code null}
 * si aucune n'en a. Calculé à la volée comme le reste des statistiques (rien n'est matérialisé :
 * une série supprimée ne compte plus jamais, règle 77).
 */
public final class CalorieEstimator {

    /** Durée d'effort supposée pour une répétition quand la série n'a pas de durée. */
    public static final int SECONDS_PER_REPETITION = 3;

    private static final BigDecimal SIXTY = BigDecimal.valueOf(60);
    private static final int SCALE = 1;

    private CalorieEstimator() {}

    /** Calories estimées pour une série, ou {@code null} si on ne peut pas estimer. */
    public static BigDecimal estimate(Set set) {
        if (set == null || set.getSessionExercise() == null) {
            return null;
        }
        return estimate(set.getSessionExercise().getExercise(), set.getRepetitions(), set.getDurationSeconds());
    }

    /** Calories estimées pour une série de cet exercice, ou {@code null} si on ne peut pas estimer. */
    public static BigDecimal estimate(Exercise exercise, Integer repetitions, Integer durationSeconds) {
        if (exercise == null || exercise.getEstimatedCaloriesPerMinute() == null) {
            return null;
        }
        Integer effortSeconds = effortSeconds(repetitions, durationSeconds);
        if (effortSeconds == null) {
            return null;
        }
        return exercise.getEstimatedCaloriesPerMinute()
                .multiply(BigDecimal.valueOf(effortSeconds))
                .divide(SIXTY, SCALE, RoundingMode.HALF_UP);
    }

    /** Somme des estimations non nulles, ou {@code null} si aucune valeur n'est estimable. */
    public static BigDecimal sum(Collection<BigDecimal> estimates) {
        return estimates.stream()
                .filter(Objects::nonNull)
                .reduce(BigDecimal::add)
                .map(total -> total.setScale(SCALE, RoundingMode.HALF_UP))
                .orElse(null);
    }

    private static Integer effortSeconds(Integer repetitions, Integer durationSeconds) {
        if (durationSeconds != null && durationSeconds > 0) {
            return durationSeconds;
        }
        if (repetitions != null && repetitions > 0) {
            return repetitions * SECONDS_PER_REPETITION;
        }
        return null;
    }
}
