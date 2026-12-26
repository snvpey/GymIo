package com.gymio.session;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.fonte.FonteService;
import com.gymio.fonte.FonteSource;
import com.gymio.media.MediaUrlSigner;
import com.gymio.session.dto.AddSessionExerciseRequest;
import com.gymio.session.dto.CalendarSummaryResponse;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.session.dto.SessionFrequencyResponse;
import com.gymio.session.dto.SessionPhotoRequest;
import com.gymio.session.dto.SessionPhotoResponse;
import com.gymio.session.dto.SessionSummaryResponse;
import com.gymio.session.dto.StartSessionRequest;
import com.gymio.session.dto.StreakResponse;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workout-sessions")
public class WorkoutSessionController {

    private final WorkoutSessionService workoutSessionService;
    private final SessionPhotoService sessionPhotoService;
    private final MediaUrlSigner mediaUrlSigner;
    private final FonteService fonteService;

    public WorkoutSessionController(
            WorkoutSessionService workoutSessionService,
            SessionPhotoService sessionPhotoService,
            MediaUrlSigner mediaUrlSigner,
            FonteService fonteService) {
        this.workoutSessionService = workoutSessionService;
        this.sessionPhotoService = sessionPhotoService;
        this.mediaUrlSigner = mediaUrlSigner;
        this.fonteService = fonteService;
    }

    /** The session photo (GYM-208) is stored unsigned and signed on the way out (KAN-107). */
    private SessionDetailResponse signed(SessionDetailResponse response) {
        return response.withPhotoUrl(mediaUrlSigner::toClientUrl);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SessionDetailResponse start(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody StartSessionRequest request) {
        return signed(workoutSessionService.start(authenticatedUser.id(), request));
    }

    @GetMapping
    public Page<SessionSummaryResponse> list(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PageableDefault(size = 20) Pageable pageable) {
        return workoutSessionService.list(authenticatedUser.id(), pageable);
    }

    @GetMapping("/calendar")
    public List<LocalDate> getCalendarDays(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @RequestParam int year, @RequestParam int month) {
        return workoutSessionService.getCalendarDays(authenticatedUser.id(), year, month);
    }

    @GetMapping("/calendar/summary")
    public CalendarSummaryResponse getCalendarSummary(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @RequestParam int year, @RequestParam int month) {
        return workoutSessionService.getCalendarSummary(authenticatedUser.id(), year, month);
    }

    @GetMapping("/calendar/day")
    public List<SessionSummaryResponse> getSessionsForDay(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @RequestParam LocalDate date) {
        return workoutSessionService.getSessionsForDay(authenticatedUser.id(), date);
    }

    @GetMapping("/streak")
    public StreakResponse getStreak(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return workoutSessionService.getStreaks(authenticatedUser.id());
    }

    @GetMapping("/frequency")
    public SessionFrequencyResponse getFrequency(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return workoutSessionService.getFrequency(authenticatedUser.id());
    }

    /**
     * The caller's currently in-progress session, if any - lets the client resume a session that
     * was started earlier (another app launch, another device) instead of only finding out it
     * exists via the 409-like "session.already-in-progress" error from {@link #start}.
     */
    @GetMapping("/current")
    public ResponseEntity<SessionDetailResponse> getCurrent(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return workoutSessionService
                .getCurrent(authenticatedUser.id())
                .map(this::signed)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/{id}")
    public SessionDetailResponse getDetail(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        return signed(workoutSessionService.getDetail(authenticatedUser.id(), id));
    }

    @PutMapping("/{id}/complete")
    public SessionDetailResponse complete(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        // GYM-215: the Fonte earned is shown as « +10 Fonte » on the end screen.
        return signed(workoutSessionService.complete(authenticatedUser.id(), id))
                .withFonteEarned(fonteService.earnedFor(authenticatedUser.id(), FonteSource.SESSION, id));
    }

    @PutMapping("/{id}/cancel")
    public SessionDetailResponse cancel(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        return signed(workoutSessionService.cancel(authenticatedUser.id(), id));
    }

    @PutMapping("/{id}/exclude")
    public SessionDetailResponse exclude(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        return signed(workoutSessionService.excludeFromStats(authenticatedUser.id(), id));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PathVariable UUID id) {
        // Through the photo service so the session photo file (GYM-208) goes with the session.
        sessionPhotoService.deleteSession(authenticatedUser.id(), id);
    }

    /**
     * Photo taken at the end of a completed session (GYM-208): the URL returned by
     * {@code POST /api/media/uploads}, or null to remove it. Seen by followers only when the
     * session is shared in the feed.
     */
    @PutMapping("/{id}/photo")
    public SessionPhotoResponse setPhoto(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PathVariable UUID id,
            @Valid @RequestBody SessionPhotoRequest request) {
        return sessionPhotoService
                .setPhoto(authenticatedUser.id(), id, request.photoUrl())
                .withPhotoUrl(mediaUrlSigner::toClientUrl);
    }

    @PostMapping("/{id}/session-exercises")
    @ResponseStatus(HttpStatus.CREATED)
    public SessionDetailResponse addExercise(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PathVariable UUID id,
            @Valid @RequestBody AddSessionExerciseRequest request) {
        return signed(workoutSessionService.addExercise(authenticatedUser.id(), id, request));
    }

    @DeleteMapping("/{id}/session-exercises/{sessionExerciseId}")
    public SessionDetailResponse removeExercise(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PathVariable UUID id,
            @PathVariable UUID sessionExerciseId) {
        return signed(workoutSessionService.removeExercise(authenticatedUser.id(), id, sessionExerciseId));
    }
}
