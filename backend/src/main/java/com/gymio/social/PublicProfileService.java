package com.gymio.social;

import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.performance.PerformanceService;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.social.dto.ProfileSummaryResponse;
import com.gymio.social.dto.PublicMuscleResponse;
import com.gymio.social.dto.PublicProfileResponse;
import com.gymio.social.dto.PublicProfileSettingsRequest;
import com.gymio.social.dto.PublicProfileSettingsResponse;
import com.gymio.social.dto.PublicRecordResponse;
import com.gymio.statistics.StatisticsService;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Public profile by user name and account search (GYM-165). The access rule lives here, in one
 * place: a private profile exposes only user name and avatar, a public one adds exactly the items
 * its owner ticked. Body weight and measurements are never read by this service.
 */
@Service
public class PublicProfileService {

    static final int SEARCH_MIN_LENGTH = 2;
    static final int SEARCH_MAX_LENGTH = 50;
    static final int PUBLIC_RECORDS_LIMIT = 5;
    static final int MUSCLES_WINDOW_DAYS = 30;

    private final UserRepository userRepository;
    private final WorkoutSessionRepository workoutSessionRepository;
    private final PerformanceService performanceService;
    private final StatisticsService statisticsService;

    public PublicProfileService(
            UserRepository userRepository,
            WorkoutSessionRepository workoutSessionRepository,
            PerformanceService performanceService,
            StatisticsService statisticsService) {
        this.userRepository = userRepository;
        this.workoutSessionRepository = workoutSessionRepository;
        this.performanceService = performanceService;
        this.statisticsService = statisticsService;
    }

    @Transactional(readOnly = true)
    public PublicProfileSettingsResponse getSettings(UUID userId) {
        return toSettings(requireUser(userId));
    }

    @Transactional
    public PublicProfileSettingsResponse updateSettings(UUID userId, PublicProfileSettingsRequest request) {
        User user = requireUser(userId);
        user.setPublicProfile(request.publicProfile());
        user.setPublicShowSessions(request.showSessions());
        user.setPublicShowRecords(request.showRecords());
        user.setPublicShowMuscles(request.showMuscles());
        return toSettings(user);
    }

    /** Accounts whose user name starts with {@code query}, case ignored. Too short a query finds nothing. */
    @Transactional(readOnly = true)
    public List<ProfileSummaryResponse> search(String query) {
        String prefix = query == null ? "" : query.trim();
        if (prefix.length() < SEARCH_MIN_LENGTH || prefix.length() > SEARCH_MAX_LENGTH) {
            return List.of();
        }
        return userRepository
                .findTop20ByDisplayNameStartingWithIgnoreCaseAndProfileCompletedAtIsNotNullOrderByDisplayNameAsc(prefix)
                .stream()
                .map(user -> new ProfileSummaryResponse(user.getDisplayName(), user.getAvatarUrl()))
                .toList();
    }

    @Transactional(readOnly = true)
    public PublicProfileResponse getProfile(String username) {
        User user = userRepository
                .findByDisplayNameIgnoreCase(username == null ? "" : username.trim())
                .filter(User::isProfileComplete)
                .orElseThrow(() -> new ResourceNotFoundException("Profile not found"));

        if (!user.isPublicProfile()) {
            return new PublicProfileResponse(user.getDisplayName(), user.getAvatarUrl(), false, null, null, null);
        }

        Long completedSessions = user.isPublicShowSessions()
                ? workoutSessionRepository.countByUserIdAndStatus(user.getId(), SessionStatus.COMPLETED)
                : null;
        List<PublicRecordResponse> records = user.isPublicShowRecords()
                ? performanceService.getPublicTopRecords(user.getId(), PUBLIC_RECORDS_LIMIT).stream()
                        .map(r -> new PublicRecordResponse(
                                r.exerciseCode(), r.exerciseName(), r.estimatedOneRepMaxKg(), r.achievedAt()))
                        .toList()
                : null;
        List<PublicMuscleResponse> muscles = user.isPublicShowMuscles()
                ? statisticsService
                        .getMuscleStatistics(
                                user.getId(), Instant.now().minus(MUSCLES_WINDOW_DAYS, ChronoUnit.DAYS))
                        .stream()
                        .filter(m -> m.setsCount() > 0)
                        .map(m -> new PublicMuscleResponse(m.muscleCode(), m.muscleName(), m.setsCount()))
                        .toList()
                : null;

        return new PublicProfileResponse(
                user.getDisplayName(), user.getAvatarUrl(), true, completedSessions, records, muscles);
    }

    private PublicProfileSettingsResponse toSettings(User user) {
        return new PublicProfileSettingsResponse(
                user.isPublicProfile(),
                user.isPublicShowSessions(),
                user.isPublicShowRecords(),
                user.isPublicShowMuscles());
    }

    private User requireUser(UUID userId) {
        return userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
