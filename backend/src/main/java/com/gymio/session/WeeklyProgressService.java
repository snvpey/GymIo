package com.gymio.session;

import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.session.dto.WeekProgressResponse;
import com.gymio.session.dto.WeeklyProgressResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Weekly figures of the Progrès screen (GYM-211): completed sessions, their duration and the
 * external volume (reps x external load) per week, from the user's real history only.
 */
@Service
public class WeeklyProgressService {

    static final int DEFAULT_WEEKS = 12;
    static final int MAX_WEEKS = 52;

    private final WorkoutSessionRepository workoutSessionRepository;
    private final SetRepository setRepository;
    private final UserRepository userRepository;

    public WeeklyProgressService(
            WorkoutSessionRepository workoutSessionRepository, SetRepository setRepository, UserRepository userRepository) {
        this.workoutSessionRepository = workoutSessionRepository;
        this.setRepository = setRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public WeeklyProgressResponse getWeeklyProgress(UUID userId, int requestedWeeks) {
        int weekCount = Math.max(1, Math.min(requestedWeeks, MAX_WEEKS));
        User user = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));

        LocalDate currentWeekStart = weekStart(LocalDate.now(ZoneOffset.UTC));
        LocalDate firstWeekStart = currentWeekStart.minusWeeks(weekCount - 1L);
        LocalDate accountWeekStart = weekStart(user.getCreatedAt().atZone(ZoneOffset.UTC).toLocalDate());
        Instant from = firstWeekStart.atStartOfDay(ZoneOffset.UTC).toInstant();
        // Between is inclusive: stop one nanosecond before next Monday.
        Instant to = currentWeekStart.plusWeeks(1).atStartOfDay(ZoneOffset.UTC).toInstant().minusNanos(1);

        Map<LocalDate, Integer> sessions = new HashMap<>();
        Map<LocalDate, Long> durations = new HashMap<>();
        TreeSet<LocalDate> trainingDays = new TreeSet<>();
        LocalDate previousWeekStart = currentWeekStart.minusWeeks(1);
        for (WorkoutSession session :
                workoutSessionRepository.findByUserIdAndStatusAndStartedAtBetween(userId, SessionStatus.COMPLETED, from, to)) {
            LocalDate day = session.getStartedAt().atZone(ZoneOffset.UTC).toLocalDate();
            LocalDate week = weekStart(day);
            sessions.merge(week, 1, Integer::sum);
            if (session.getEndedAt() != null) {
                long seconds = Math.max(0, Duration.between(session.getStartedAt(), session.getEndedAt()).getSeconds());
                durations.merge(week, seconds, Long::sum);
            }
            if (!week.isBefore(previousWeekStart)) {
                trainingDays.add(day);
            }
        }

        Map<LocalDate, BigDecimal> volumes = new HashMap<>();
        for (Set set :
                setRepository.findBySessionExercise_Session_UserIdAndSessionExercise_Session_StatusAndSessionExercise_Session_StartedAtBetween(
                        userId, SessionStatus.COMPLETED, from, to)) {
            BigDecimal load = set.getExternalLoadKg();
            if (set.getRepetitions() == null || load == null || load.signum() <= 0) {
                continue;
            }
            LocalDate week = weekStart(set.getSessionExercise().getSession().getStartedAt().atZone(ZoneOffset.UTC).toLocalDate());
            volumes.merge(week, load.multiply(BigDecimal.valueOf(set.getRepetitions())), BigDecimal::add);
        }

        List<WeekProgressResponse> weeks = new ArrayList<>(weekCount);
        for (LocalDate week = firstWeekStart; !week.isAfter(currentWeekStart); week = week.plusWeeks(1)) {
            if (week.isBefore(accountWeekStart)) {
                weeks.add(new WeekProgressResponse(week, null, null, null));
                continue;
            }
            int count = sessions.getOrDefault(week, 0);
            BigDecimal volume = volumes.get(week);
            if (volume == null && count == 0) {
                volume = BigDecimal.ZERO;
            }
            weeks.add(new WeekProgressResponse(week, count, durations.getOrDefault(week, 0L), volume));
        }
        return new WeeklyProgressResponse(weeks, List.copyOf(trainingDays));
    }

    static LocalDate weekStart(LocalDate day) {
        return day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }
}
