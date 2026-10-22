package com.gymio.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.SessionStatus;
import com.gymio.session.WorkoutSession;
import com.gymio.session.WorkoutSessionRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class CalculatedLevelServiceTest {

    private static final Instant START = Instant.parse("2025-01-06T08:00:00Z");

    @Mock
    private WorkoutSessionRepository workoutSessionRepository;

    /** {@code count} séances régulièrement réparties sur {@code spanDays} jours. */
    private static List<Instant> history(int count, long spanDays) {
        List<Instant> starts = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            long offsetSeconds = count == 1 ? 0 : Duration.ofDays(spanDays).toSeconds() * i / (count - 1);
            starts.add(START.plusSeconds(offsetSeconds));
        }
        return starts;
    }

    @Test
    void fromHistory_isNullWithoutEnoughSessions() {
        assertThat(CalculatedLevelService.fromHistory(List.of())).isNull();
        assertThat(CalculatedLevelService.fromHistory(history(CalculatedLevelService.MIN_SESSIONS - 1, 30)))
                .isNull();
    }

    @Test
    void fromHistory_isBeginnerOnceEnoughSessions() {
        assertThat(CalculatedLevelService.fromHistory(history(CalculatedLevelService.MIN_SESSIONS, 14)))
                .isEqualTo(ExperienceLevel.BEGINNER);
    }

    @Test
    void fromHistory_isIntermediateWhenVolumeAndSpanReached() {
        assertThat(CalculatedLevelService.fromHistory(history(36, 84))).isEqualTo(ExperienceLevel.INTERMEDIATE);
    }

    @Test
    void fromHistory_requiresBothVolumeAndSpan() {
        // Beaucoup de séances en peu de temps : pas assez d'ancienneté.
        assertThat(CalculatedLevelService.fromHistory(history(60, 30))).isEqualTo(ExperienceLevel.BEGINNER);
        // Longue ancienneté mais peu de séances.
        assertThat(CalculatedLevelService.fromHistory(history(20, 400))).isEqualTo(ExperienceLevel.BEGINNER);
        // Assez pour INTERMEDIATE mais pas pour ADVANCED (ancienneté insuffisante).
        assertThat(CalculatedLevelService.fromHistory(history(200, 200))).isEqualTo(ExperienceLevel.INTERMEDIATE);
    }

    @Test
    void fromHistory_isAdvancedWhenVolumeAndSpanReached() {
        assertThat(CalculatedLevelService.fromHistory(history(150, 365))).isEqualTo(ExperienceLevel.ADVANCED);
    }

    @Test
    void fromHistory_doesNotDependOnOrder() {
        List<Instant> starts = new ArrayList<>(history(40, 100));
        java.util.Collections.reverse(starts);
        assertThat(CalculatedLevelService.fromHistory(starts)).isEqualTo(ExperienceLevel.INTERMEDIATE);
    }

    @Test
    void calculate_onlyUsesCompletedSessions() {
        UUID userId = UUID.randomUUID();
        List<WorkoutSession> completed = history(36, 84).stream()
                .map(startedAt -> {
                    WorkoutSession session = new WorkoutSession();
                    session.setStartedAt(startedAt);
                    session.setStatus(SessionStatus.COMPLETED);
                    return session;
                })
                .toList();
        when(workoutSessionRepository.findByUserIdAndStatus(userId, SessionStatus.COMPLETED)).thenReturn(completed);

        CalculatedLevelService service = new CalculatedLevelService(workoutSessionRepository);

        assertThat(service.calculate(userId)).isEqualTo(ExperienceLevel.INTERMEDIATE);
    }
}
