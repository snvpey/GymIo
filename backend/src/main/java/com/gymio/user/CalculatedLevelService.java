package com.gymio.user;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.SessionStatus;
import com.gymio.session.WorkoutSession;
import com.gymio.session.WorkoutSessionRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Niveau global calculé (KAN-39, Besoin.txt section 8). Calculé à la volée depuis l'historique
 * des séances réellement terminées, jamais stocké ni accepté en entrée : il ne peut donc jamais
 * écraser le niveau déclaré, qui reste un champ distinct choisi par l'utilisateur.
 *
 * <p>Première version basée sur l'historique d'entraînement (nombre de séances terminées et
 * ancienneté de la pratique dans l'app), le seul signal disponible pour tous les exercices sans
 * barème par exercice. Quand le niveau par exercice existera (KAN-40, section 9), il pourra
 * alimenter ce calcul ; le contrat (un {@link ExperienceLevel} ou {@code null}) ne change pas.
 *
 * <p>Seules les séances {@link SessionStatus#COMPLETED} comptent, comme pour les statistiques :
 * une séance exclue des statistiques (passée en {@code CANCELLED}) ou supprimée sort aussi du
 * calcul.
 */
@Service
public class CalculatedLevelService {

    /** En dessous, pas assez de données : le niveau calculé reste {@code null} (pas de faux signal). */
    static final int MIN_SESSIONS = 6;

    static final int INTERMEDIATE_MIN_SESSIONS = 36;
    static final Duration INTERMEDIATE_MIN_SPAN = Duration.ofDays(84);

    static final int ADVANCED_MIN_SESSIONS = 150;
    static final Duration ADVANCED_MIN_SPAN = Duration.ofDays(365);

    private final WorkoutSessionRepository workoutSessionRepository;

    public CalculatedLevelService(WorkoutSessionRepository workoutSessionRepository) {
        this.workoutSessionRepository = workoutSessionRepository;
    }

    @Transactional(readOnly = true)
    public ExperienceLevel calculate(UUID userId) {
        List<Instant> startedAts = workoutSessionRepository
                .findByUserIdAndStatus(userId, SessionStatus.COMPLETED)
                .stream()
                .map(WorkoutSession::getStartedAt)
                .toList();
        return fromHistory(startedAts);
    }

    /**
     * Règle pure, testable sans base : les deux critères (volume de séances ET ancienneté) doivent
     * être atteints, pour qu'un gros rattrapage sur quelques semaines ne suffise pas à passer
     * ADVANCED.
     */
    static ExperienceLevel fromHistory(List<Instant> completedSessionStarts) {
        int count = completedSessionStarts.size();
        if (count < MIN_SESSIONS) {
            return null;
        }

        Instant first = completedSessionStarts.stream().min(Instant::compareTo).orElseThrow();
        Instant last = completedSessionStarts.stream().max(Instant::compareTo).orElseThrow();
        Duration span = Duration.between(first, last);

        if (count >= ADVANCED_MIN_SESSIONS && span.compareTo(ADVANCED_MIN_SPAN) >= 0) {
            return ExperienceLevel.ADVANCED;
        }
        if (count >= INTERMEDIATE_MIN_SESSIONS && span.compareTo(INTERMEDIATE_MIN_SPAN) >= 0) {
            return ExperienceLevel.INTERMEDIATE;
        }
        return ExperienceLevel.BEGINNER;
    }
}
