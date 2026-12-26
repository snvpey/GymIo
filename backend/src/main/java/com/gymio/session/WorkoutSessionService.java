package com.gymio.session;

import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseRepository;
import com.gymio.exercise.ExerciseTranslationRepository;
import com.gymio.session.dto.AddSessionExerciseRequest;
import com.gymio.session.dto.CalendarSummaryResponse;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.SessionExerciseResponse;
import com.gymio.session.dto.SessionFrequencyResponse;
import com.gymio.session.dto.SessionSummaryResponse;
import com.gymio.session.dto.SetResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.session.dto.StreakResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.workout.Workout;
import com.gymio.workout.WorkoutExercise;
import com.gymio.workout.WorkoutExerciseRepository;
import com.gymio.workout.WorkoutRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.time.temporal.WeekFields;
import java.util.List;
import java.util.Comparator;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkoutSessionService {

    private static final String LOCALE = "fr-FR";

    private final WorkoutSessionRepository workoutSessionRepository;
    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final WorkoutRepository workoutRepository;
    private final WorkoutExerciseRepository workoutExerciseRepository;
    private final ExerciseTranslationRepository exerciseTranslationRepository;
    private final ExerciseRepository exerciseRepository;
    private final UserRepository userRepository;
    private final ApplicationEventPublisher eventPublisher;

    public WorkoutSessionService(
            WorkoutSessionRepository workoutSessionRepository,
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            WorkoutRepository workoutRepository,
            WorkoutExerciseRepository workoutExerciseRepository,
            ExerciseTranslationRepository exerciseTranslationRepository,
            ExerciseRepository exerciseRepository,
            UserRepository userRepository,
            ApplicationEventPublisher eventPublisher) {
        this.workoutSessionRepository = workoutSessionRepository;
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.workoutRepository = workoutRepository;
        this.workoutExerciseRepository = workoutExerciseRepository;
        this.exerciseTranslationRepository = exerciseTranslationRepository;
        this.exerciseRepository = exerciseRepository;
        this.userRepository = userRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public SessionDetailResponse start(UUID userId, StartSessionRequest request) {
        if (workoutSessionRepository.existsByUserIdAndStatus(userId, SessionStatus.IN_PROGRESS)) {
            throw new BusinessRuleException("session.already-in-progress", "A session is already in progress");
        }

        Workout workout = workoutRepository
                .findByIdAndOwnerUserId(request.workoutId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Workout not found"));
        User user = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));

        WorkoutSession session = new WorkoutSession();
        session.setUser(user);
        session.setWorkout(workout);
        session.setStartedAt(Instant.now());
        session.setStatus(SessionStatus.IN_PROGRESS);
        session = workoutSessionRepository.save(session);

        List<WorkoutExercise> workoutExercises = workoutExerciseRepository.findByWorkoutIdOrderByOrderIndex(workout.getId());
        for (WorkoutExercise workoutExercise : workoutExercises) {
            SessionExercise sessionExercise = new SessionExercise();
            sessionExercise.setSession(session);
            sessionExercise.setExercise(workoutExercise.getExercise());
            sessionExercise.setOrderIndex(workoutExercise.getOrderIndex());
            sessionExercise.setPlannedRestSeconds(workoutExercise.getRestSeconds());
            sessionExerciseRepository.save(sessionExercise);
        }

        return toDetail(session);
    }

    @Transactional(readOnly = true)
    public Page<SessionSummaryResponse> list(UUID userId, Pageable pageable) {
        return workoutSessionRepository.findByUserId(userId, pageable).map(session -> new SessionSummaryResponse(
                session.getId(),
                session.getWorkout().getId(),
                session.getWorkout().getName(),
                session.getStatus(),
                session.getStartedAt(),
                session.getEndedAt()));
    }

    /** Distinct calendar days in {@code year}/{@code month} with at least one COMPLETED session. */
    @Transactional(readOnly = true)
    public List<LocalDate> getCalendarDays(UUID userId, int year, int month) {
        YearMonth yearMonth = YearMonth.of(year, month);
        Instant from = yearMonth.atDay(1).atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant to = yearMonth.atEndOfMonth().plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();

        Set<LocalDate> days = new TreeSet<>();
        for (WorkoutSession session :
                workoutSessionRepository.findByUserIdAndStatusAndStartedAtBetween(userId, SessionStatus.COMPLETED, from, to)) {
            days.add(session.getStartedAt().atZone(ZoneOffset.UTC).toLocalDate());
        }
        return List.copyOf(days);
    }

    /**
     * Completed sessions for one specific calendar day, sorted earliest-first - lets the
     * Performance - Activité calendar answer "which workout(s) did I do that day" when the user
     * taps a day (item 12/13 of the feature request). Bucketed with the same UTC day boundaries
     * as {@link #getCalendarDays}, so a day the calendar marks as trained always has a matching,
     * non-empty result here.
     */
    @Transactional(readOnly = true)
    public List<SessionSummaryResponse> getSessionsForDay(UUID userId, LocalDate date) {
        Instant from = date.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant to = date.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();

        return workoutSessionRepository
                .findByUserIdAndStatusAndStartedAtBetween(userId, SessionStatus.COMPLETED, from, to)
                .stream()
                .sorted(Comparator.comparing(WorkoutSession::getStartedAt))
                .map(session -> new SessionSummaryResponse(
                        session.getId(),
                        session.getWorkout().getId(),
                        session.getWorkout().getName(),
                        session.getStatus(),
                        session.getStartedAt(),
                        session.getEndedAt()))
                .toList();
    }

    /**
     * "Ce mois-ci" summary for the Performance — Activité screen: real completed-session counts
     * and durations for {@code year}/{@code month}, no fabricated figures. Reuses the same
     * COMPLETED + date-range query as {@link #getCalendarDays}.
     */
    @Transactional(readOnly = true)
    public CalendarSummaryResponse getCalendarSummary(UUID userId, int year, int month) {
        YearMonth yearMonth = YearMonth.of(year, month);
        Instant from = yearMonth.atDay(1).atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant to = yearMonth.atEndOfMonth().plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();

        List<WorkoutSession> sessions =
                workoutSessionRepository.findByUserIdAndStatusAndStartedAtBetween(userId, SessionStatus.COMPLETED, from, to);

        long totalDurationMinutes = sessions.stream()
                .filter(session -> session.getEndedAt() != null)
                .mapToLong(session -> Duration.between(session.getStartedAt(), session.getEndedAt()).toMinutes())
                .sum();

        WeekFields weekFields = WeekFields.of(Locale.FRANCE);
        int activeWeeksCount = (int) sessions.stream()
                .map(session -> session.getStartedAt().atZone(ZoneOffset.UTC).toLocalDate().get(weekFields.weekOfWeekBasedYear()))
                .distinct()
                .count();

        return new CalendarSummaryResponse(sessions.size(), totalDurationMinutes, activeWeeksCount);
    }

    /**
     * Real training-frequency counts for the Performance — Activité rotating stat badge (item
     * 14): sessions in the current ISO week / calendar month / calendar year, plus a lifetime
     * average per week. The average is total completed sessions divided by the number of weeks
     * elapsed since the earliest one (inclusive) - never a fabricated or rounded-up figure, and
     * 0 for a user with no completed sessions yet rather than a division by zero.
     */
    @Transactional(readOnly = true)
    public SessionFrequencyResponse getFrequency(UUID userId) {
        List<WorkoutSession> completedSessions = workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED);
        if (completedSessions.isEmpty()) {
            return new SessionFrequencyResponse(0, 0, 0, 0.0);
        }

        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        WeekFields weekFields = WeekFields.of(Locale.FRANCE);
        int currentWeek = today.get(weekFields.weekOfWeekBasedYear());
        int currentWeekBasedYear = today.get(weekFields.weekBasedYear());

        int thisWeekCount = 0;
        int thisMonthCount = 0;
        int thisYearCount = 0;
        LocalDate earliestDay = today;
        for (WorkoutSession session : completedSessions) {
            LocalDate day = session.getStartedAt().atZone(ZoneOffset.UTC).toLocalDate();
            if (day.isBefore(earliestDay)) {
                earliestDay = day;
            }
            if (day.getYear() == today.getYear()) {
                thisYearCount++;
                if (day.getMonthValue() == today.getMonthValue()) {
                    thisMonthCount++;
                }
            }
            if (day.get(weekFields.weekBasedYear()) == currentWeekBasedYear && day.get(weekFields.weekOfWeekBasedYear()) == currentWeek) {
                thisWeekCount++;
            }
        }

        long weeksElapsed = Math.max(1, ChronoUnit.WEEKS.between(earliestDay, today) + 1);
        double averagePerWeek = Math.round((completedSessions.size() / (double) weeksElapsed) * 10) / 10.0;

        return new SessionFrequencyResponse(thisWeekCount, thisMonthCount, thisYearCount, averagePerWeek);
    }

    /**
     * Current and longest-ever streaks (Home screen) computed from the user's FULL completed-session
     * history — unlike the client's old 3-month rolling window, this never misses an earlier, longer
     * streak. A "current" streak still counts today even if no session is logged yet today, as long
     * as yesterday was active (mirrors the prior client-side rule).
     */
    @Transactional(readOnly = true)
    public StreakResponse getStreaks(UUID userId) {
        Set<LocalDate> activeDays = new TreeSet<>();
        for (WorkoutSession session : workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED)) {
            activeDays.add(session.getStartedAt().atZone(ZoneOffset.UTC).toLocalDate());
        }

        if (activeDays.isEmpty()) {
            return new StreakResponse(0, 0);
        }

        int longestStreak = 0;
        int runningStreak = 0;
        LocalDate previousDay = null;
        for (LocalDate day : activeDays) {
            if (previousDay != null && day.equals(previousDay.plusDays(1))) {
                runningStreak += 1;
            } else {
                runningStreak = 1;
            }
            longestStreak = Math.max(longestStreak, runningStreak);
            previousDay = day;
        }

        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        LocalDate cursor = activeDays.contains(today) ? today : today.minusDays(1);
        int currentStreak = 0;
        while (activeDays.contains(cursor)) {
            currentStreak += 1;
            cursor = cursor.minusDays(1);
        }

        return new StreakResponse(currentStreak, longestStreak);
    }

    /**
     * The user's currently running session, if any - lets the client re-attach to a session
     * that's IN_PROGRESS on the server even if the app has no local memory of having started it
     * (a cold start, a reinstall, a session started from another device). Reuses the existing
     * {@code findByUserIdAndStatus} query rather than adding a new repository method; a user can
     * only ever have one IN_PROGRESS session at a time (enforced in {@link #start}), so the first
     * match is the only one that matters.
     */
    @Transactional(readOnly = true)
    public Optional<SessionDetailResponse> getCurrent(UUID userId) {
        return workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.IN_PROGRESS).stream()
                .findFirst()
                .map(this::toDetail);
    }

    @Transactional(readOnly = true)
    public SessionDetailResponse getDetail(UUID userId, UUID sessionId) {
        return toDetail(requireOwnedSession(userId, sessionId));
    }

    /**
     * Adds an ad-hoc exercise slot to a session that's already running — a swap or an extra
     * exercise the user decides on mid-workout. Only ever touches {@code session_exercises} for
     * THIS session; the Workout template it was started from is never written to (see
     * {@link SessionExercise}'s class doc), so this never affects other/future sessions of the
     * same workout.
     */
    @Transactional
    public SessionDetailResponse addExercise(UUID userId, UUID sessionId, AddSessionExerciseRequest request) {
        WorkoutSession session = requireInProgressSession(userId, sessionId);
        Exercise exercise = exerciseRepository
                .findById(request.exerciseId())
                .orElseThrow(() -> new ResourceNotFoundException("Exercise not found"));

        int nextOrderIndex = sessionExerciseRepository.findBySessionIdOrderByOrderIndex(sessionId).stream()
                .mapToInt(SessionExercise::getOrderIndex)
                .max()
                .orElse(-1)
                + 1;

        SessionExercise sessionExercise = new SessionExercise();
        sessionExercise.setSession(session);
        sessionExercise.setExercise(exercise);
        sessionExercise.setOrderIndex(nextOrderIndex);
        sessionExercise.setPlannedRestSeconds(request.plannedRestSeconds());
        sessionExerciseRepository.save(sessionExercise);

        return toDetail(session);
    }

    /**
     * Removes an exercise slot (and its sets, via cascade) from a session that's already running —
     * scoped to this session only, same guarantee as {@link #addExercise} in reverse.
     */
    @Transactional
    public SessionDetailResponse removeExercise(UUID userId, UUID sessionId, UUID sessionExerciseId) {
        WorkoutSession session = requireInProgressSession(userId, sessionId);
        SessionExercise sessionExercise = sessionExerciseRepository
                .findById(sessionExerciseId)
                .filter(se -> se.getSession().getId().equals(sessionId))
                .orElseThrow(() -> new ResourceNotFoundException("Session exercise not found"));

        sessionExerciseRepository.delete(sessionExercise);
        return toDetail(session);
    }

    @Transactional
    public SessionDetailResponse complete(UUID userId, UUID sessionId) {
        WorkoutSession session = requireInProgressSession(userId, sessionId);
        session.setStatus(SessionStatus.COMPLETED);
        session.setEndedAt(Instant.now());
        // GYM-167: shared or not per the user's default; the end screen lets them change it.
        session.setShared(session.getUser().isShareSessionsByDefault());
        SessionDetailResponse detail = toDetail(workoutSessionRepository.save(session));
        eventPublisher.publishEvent(new SessionCompletedEvent(userId, sessionId));
        return detail;
    }

    @Transactional
    public SessionDetailResponse cancel(UUID userId, UUID sessionId) {
        WorkoutSession session = requireInProgressSession(userId, sessionId);
        session.setStatus(SessionStatus.CANCELLED);
        session.setEndedAt(Instant.now());
        return toDetail(workoutSessionRepository.save(session));
    }

    /**
     * "Exclure des statistiques" from a Performance - Activité day-detail card: the session and
     * its sets stay in the database (unlike {@link #delete}), but flipping its status to
     * CANCELLED is enough to drop it out of every COMPLETED-only aggregate above (calendar days,
     * calendar summary, frequency, streaks) - all of them already filter on
     * {@code SessionStatus.COMPLETED}, so no separate "excluded" flag or extra filtering is
     * needed anywhere else. Deliberately a different entry point from {@link #cancel}, which is
     * only for abandoning a session that's still IN_PROGRESS - this one only accepts an already
     * COMPLETED session, since excluding an in-progress or already-cancelled one makes no sense.
     */
    @Transactional
    public SessionDetailResponse excludeFromStats(UUID userId, UUID sessionId) {
        WorkoutSession session = requireOwnedSession(userId, sessionId);
        if (session.getStatus() != SessionStatus.COMPLETED) {
            throw new BusinessRuleException(
                    "session.not-completed", "Only a completed session can be excluded from stats");
        }
        session.setStatus(SessionStatus.CANCELLED);
        return toDetail(workoutSessionRepository.save(session));
    }

    @Transactional
    public void delete(UUID userId, UUID sessionId) {
        WorkoutSession session = requireOwnedSession(userId, sessionId);
        workoutSessionRepository.delete(session);
        eventPublisher.publishEvent(new SessionDeletedEvent(userId, sessionId));
    }

    private WorkoutSession requireOwnedSession(UUID userId, UUID sessionId) {
        return workoutSessionRepository
                .findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Session not found"));
    }

    private WorkoutSession requireInProgressSession(UUID userId, UUID sessionId) {
        WorkoutSession session = requireOwnedSession(userId, sessionId);
        if (session.getStatus() != SessionStatus.IN_PROGRESS) {
            throw new BusinessRuleException("session.not-in-progress", "Session is not in progress");
        }
        return session;
    }

    /**
     * Every session of the user with exercises and sets, oldest first, for the data export
     * (KAN-109). Exercise names are loaded once for the whole export instead of once per session.
     */
    @Transactional(readOnly = true)
    public List<SessionDetailResponse> listDetails(UUID userId) {
        Map<UUID, String> allNames = exerciseTranslationRepository.findByLocale(LOCALE).stream()
                .collect(Collectors.toMap(t -> t.getExercise().getId(), t -> t.getName(), (first, second) -> first));
        return workoutSessionRepository
                .findByUserId(userId, Pageable.unpaged(Sort.by(Sort.Direction.ASC, "startedAt")))
                .getContent()
                .stream()
                .map(session -> toDetail(session, allNames))
                .toList();
    }

    private SessionDetailResponse toDetail(WorkoutSession session) {
        return toDetail(session, null);
    }

    private SessionDetailResponse toDetail(WorkoutSession session, Map<UUID, String> preloadedNames) {
        List<SessionExercise> sessionExercises = sessionExerciseRepository.findBySessionIdOrderByOrderIndex(session.getId());
        List<UUID> exerciseIds = sessionExercises.stream().map(se -> se.getExercise().getId()).toList();

        Map<UUID, String> namesById = preloadedNames != null
                ? preloadedNames
                : exerciseTranslationRepository.findByLocale(LOCALE).stream()
                        .filter(t -> exerciseIds.contains(t.getExercise().getId()))
                        .collect(Collectors.toMap(t -> t.getExercise().getId(), t -> t.getName()));

        List<UUID> sessionExerciseIds = sessionExercises.stream().map(SessionExercise::getId).toList();
        Map<UUID, List<SetResponse>> setsBySessionExerciseId = setRepository.findBySessionExerciseIdIn(sessionExerciseIds).stream()
                .collect(Collectors.groupingBy(
                        s -> s.getSessionExercise().getId(),
                        Collectors.mapping(SetResponse::from, Collectors.toList())));

        List<SessionExerciseResponse> exercises = sessionExercises.stream()
                .map(se -> {
                    List<SetResponse> sets = setsBySessionExerciseId.getOrDefault(se.getId(), List.of());
                    return new SessionExerciseResponse(
                            se.getId(),
                            se.getExercise().getId(),
                            se.getExercise().getCode(),
                            namesById.getOrDefault(se.getExercise().getId(), se.getExercise().getCode()),
                            se.getOrderIndex(),
                            se.getPlannedRestSeconds(),
                            sets,
                            CalorieEstimator.sum(sets.stream().map(SetResponse::estimatedCalories).toList()));
                })
                .toList();

        return new SessionDetailResponse(
                session.getId(),
                session.getWorkout().getId(),
                session.getWorkout().getName(),
                session.getStatus(),
                session.getStartedAt(),
                session.getEndedAt(),
                exercises,
                CalorieEstimator.sum(exercises.stream().map(SessionExerciseResponse::estimatedCalories).toList()),
                session.getPhotoUrl());
    }
}
