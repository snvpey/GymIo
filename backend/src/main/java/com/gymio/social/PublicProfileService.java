package com.gymio.social;

import com.gymio.achievement.AchievementService;
import com.gymio.achievement.dto.AchievementResponse;
import com.gymio.common.enums.AchievementCategory;
import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.fonte.FonteService;
import com.gymio.performance.PerformanceService;
import com.gymio.session.WeeklyProgressService;
import com.gymio.session.WorkoutSessionRepository;
import com.gymio.social.dto.FeedItemResponse;
import com.gymio.social.dto.FollowStatsResponse;
import com.gymio.social.dto.ProfileSuggestionResponse;
import com.gymio.social.dto.ProfileSummaryResponse;
import com.gymio.social.dto.PublicBadgeResponse;
import com.gymio.social.dto.PublicMuscleResponse;
import com.gymio.social.dto.PublicProfileResponse;
import com.gymio.social.dto.PublicProfileSettingsRequest;
import com.gymio.social.dto.PublicProfileSettingsResponse;
import com.gymio.social.dto.PublicRecordResponse;
import com.gymio.social.dto.PublicWeekResponse;
import com.gymio.statistics.StatisticsService;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Public profile by user name and account search (GYM-165). The access rule lives here, in one
 * place: a private profile exposes only user name and avatar, a public one, or a private one seen
 * by an accepted follower (GYM-166), adds exactly the items its owner ticked. Accounts that
 * blocked each other neither see nor find each other. Body weight and measurements are never read
 * by this service.
 *
 * <p>GYM-210 (profile of a friend): follower counts, the 12-week evolution (sessions and duration,
 * never volume or weight), the unlocked badges (body tracking excluded), the shared sessions of
 * the Activités tab (accepted followers only, like the feed) and the profile report.
 */
@Service
public class PublicProfileService {

    private static final Logger log = LoggerFactory.getLogger(PublicProfileService.class);

    static final int SEARCH_MIN_LENGTH = 2;
    static final int SEARCH_MAX_LENGTH = 50;
    static final int PUBLIC_RECORDS_LIMIT = 5;
    static final int MUSCLES_WINDOW_DAYS = 30;
    static final int EVOLUTION_WEEKS = 12;
    /** GYM-224: at most this many suggestions per call, picked among this many active accounts. */
    static final int SUGGESTIONS_MAX = 20;
    static final int SUGGESTIONS_POOL = 50;
    /** Weight of chance against log(1 + followers) in the order of the suggestions. */
    static final double SUGGESTIONS_CHANCE = 1.5;

    private final UserRepository userRepository;
    private final WorkoutSessionRepository workoutSessionRepository;
    private final PerformanceService performanceService;
    private final StatisticsService statisticsService;
    private final FollowService followService;
    private final UserBlockRepository userBlockRepository;
    private final WeeklyProgressService weeklyProgressService;
    private final AchievementService achievementService;
    private final FeedService feedService;
    private final ProfileReportRepository profileReportRepository;
    private final FollowRepository followRepository;

    private final FonteService fonteService;

    public PublicProfileService(
            UserRepository userRepository,
            WorkoutSessionRepository workoutSessionRepository,
            PerformanceService performanceService,
            StatisticsService statisticsService,
            FollowService followService,
            UserBlockRepository userBlockRepository,
            WeeklyProgressService weeklyProgressService,
            AchievementService achievementService,
            FeedService feedService,
            ProfileReportRepository profileReportRepository,
            FollowRepository followRepository,
            FonteService fonteService) {
        this.fonteService = fonteService;
        this.userRepository = userRepository;
        this.workoutSessionRepository = workoutSessionRepository;
        this.performanceService = performanceService;
        this.statisticsService = statisticsService;
        this.followService = followService;
        this.userBlockRepository = userBlockRepository;
        this.weeklyProgressService = weeklyProgressService;
        this.achievementService = achievementService;
        this.feedService = feedService;
        this.profileReportRepository = profileReportRepository;
        this.followRepository = followRepository;
    }

    /**
     * GYM-224: accounts to follow (« Personnes à suivre » on Home). Only public, finished profiles,
     * never the viewer, an account they already follow or asked to follow, one blocked either way,
     * nor one they reported. Among the most recently active accounts, the most followed come first,
     * with a share of chance that changes from one day to the next (same order all day long).
     */
    @Transactional(readOnly = true)
    public List<ProfileSuggestionResponse> suggestions(UUID viewerId, int limit) {
        int size = Math.min(Math.max(limit, 1), SUGGESTIONS_MAX);
        java.util.Set<UUID> excluded = new java.util.HashSet<>(userBlockRepository.findHiddenUserIds(viewerId));
        followRepository.findByFollowerId(viewerId).forEach(follow -> excluded.add(follow.getFollowedId()));
        profileReportRepository
                .findByReporterIdOrderByCreatedAtAsc(viewerId)
                .forEach(report -> excluded.add(report.getReportedId()));
        List<User> candidates = userRepository
                .findSuggestionCandidates(viewerId, PageRequest.of(0, SUGGESTIONS_POOL))
                .stream()
                .filter(user -> !excluded.contains(user.getId()))
                .toList();
        java.util.Random chance = new java.util.Random(
                31L * viewerId.hashCode() + java.time.LocalDate.now(java.time.ZoneOffset.UTC).toEpochDay());
        java.util.Map<UUID, Double> scores = new java.util.HashMap<>();
        for (User user : candidates) {
            long followers = followRepository.countByFollowedIdAndStatus(user.getId(), FollowStatus.ACCEPTED);
            scores.put(user.getId(), Math.log1p(followers) + chance.nextDouble() * SUGGESTIONS_CHANCE);
        }
        return candidates.stream()
                .sorted(java.util.Comparator.comparingDouble((User user) -> scores.get(user.getId())).reversed())
                .limit(size)
                .map(user -> new ProfileSuggestionResponse(
                        user.getDisplayName(), user.getAvatarUrl(), user.getBio(), user.isDemoAccount()))
                .toList();
    }

    @Transactional(readOnly = true)
    public PublicProfileSettingsResponse getSettings(UUID userId) {
        return toSettings(requireUser(userId));
    }

    @Transactional
    public PublicProfileSettingsResponse updateSettings(UUID userId, PublicProfileSettingsRequest request) {
        User user = requireUser(userId);
        if (request.publicProfile() && !user.isPublicProfile()) {
            // A public account is followed without a request: pending ones become accepted (GYM-166).
            followService.acceptAllPending(userId);
        }
        user.setPublicProfile(request.publicProfile());
        user.setPublicShowSessions(request.showSessions());
        user.setPublicShowRecords(request.showRecords());
        user.setPublicShowMuscles(request.showMuscles());
        user.setShareSessionsByDefault(request.shareSessionsByDefault());
        if (request.defaultPostVisibility() != null) {
            user.setDefaultPostVisibility(request.defaultPostVisibility());
        }
        return toSettings(user);
    }

    /**
     * Accounts whose user name starts with {@code query}, case ignored. Too short a query finds
     * nothing. Accounts blocked by or blocking the viewer are left out (GYM-166).
     */
    @Transactional(readOnly = true)
    public List<ProfileSummaryResponse> search(UUID viewerId, String query) {
        String prefix = query == null ? "" : query.trim();
        if (prefix.length() < SEARCH_MIN_LENGTH || prefix.length() > SEARCH_MAX_LENGTH) {
            return List.of();
        }
        java.util.Set<UUID> hidden = new java.util.HashSet<>(userBlockRepository.findHiddenUserIds(viewerId));
        return userRepository
                .findTop20ByDisplayNameStartingWithIgnoreCaseAndProfileCompletedAtIsNotNullOrderByDisplayNameAsc(prefix)
                .stream()
                .filter(user -> !hidden.contains(user.getId()))
                .map(user -> new ProfileSummaryResponse(user.getDisplayName(), user.getAvatarUrl(), user.isDemoAccount()))
                .toList();
    }

    /**
     * @param viewerId the signed-in user. Their own profile is shown as strangers see it (the
     *     "preview" of the settings), so SELF never unlocks a private profile.
     */
    @Transactional(readOnly = true)
    public PublicProfileResponse getProfile(UUID viewerId, String username) {
        User user = requireVisibleUser(viewerId, username);

        ViewerRelation relation = followService.relation(viewerId, user);
        boolean contentVisible = user.isPublicProfile() || relation == ViewerRelation.FOLLOWING;
        if (!contentVisible) {
            return PublicProfileResponse.locked(
                    user.getDisplayName(), user.getAvatarUrl(), user.isPublicProfile(), relation, user.isDemoAccount());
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
        // GYM-210: regularity only (sessions and duration), and only when the sessions are shown.
        // The badges come from the sessions too, so they follow the same choice.
        List<PublicWeekResponse> evolution = user.isPublicShowSessions()
                ? weeklyProgressService.getWeeklyProgress(user.getId(), EVOLUTION_WEEKS).weeks().stream()
                        .map(w -> new PublicWeekResponse(w.weekStart(), w.sessions(), w.durationSeconds()))
                        .toList()
                : null;
        FollowStatsResponse stats = followService.stats(user.getId());

        return new PublicProfileResponse(
                user.getDisplayName(),
                user.getAvatarUrl(),
                user.isPublicProfile(),
                true,
                relation,
                completedSessions,
                records,
                muscles,
                stats.followers(),
                stats.following(),
                evolution,
                user.isPublicShowSessions() ? badges(user.getId()) : null,
                user.getBio(),
                // GYM-235: the « Bravo » come with the sessions, so they follow the same choice.
                user.isPublicShowSessions() ? stats.kudosReceived() : null,
                user.isDemoAccount(),
                // GYM-215: the Fonte total, shown with the rest of a visible profile.
                fonteService.total(user.getId()));
    }

    /**
     * Shared sessions of a profile (GYM-210, Activités tab), most recent first. Same rule as the
     * feed and the comments (GYM-167, GYM-168): the owner and their accepted followers only. Anyone
     * else gets an empty page, even on a public profile: sharing a session targets the followers.
     */
    @Transactional(readOnly = true)
    public Page<FeedItemResponse> getActivities(UUID viewerId, String username, int page, int size) {
        User user = requireVisibleUser(viewerId, username);
        ViewerRelation relation = followService.relation(viewerId, user);
        if (relation != ViewerRelation.SELF && relation != ViewerRelation.FOLLOWING) {
            return Page.empty(Pageable.ofSize(Math.min(Math.max(size, 1), FeedService.MAX_PAGE_SIZE)));
        }
        return feedService.getActivitiesOf(viewerId, user.getId(), page, size);
    }

    /**
     * Reports a profile (GYM-210). Reporting one's own profile is refused; a second report of the
     * same profile by the same person changes nothing. The report is logged for moderation.
     */
    @Transactional
    public void reportProfile(UUID viewerId, String username, String reason) {
        User user = requireVisibleUser(viewerId, username);
        if (user.getId().equals(viewerId)) {
            throw new BusinessRuleException("social.report-own-profile", "You cannot report your own profile");
        }
        if (profileReportRepository.existsByReportedIdAndReporterId(user.getId(), viewerId)) {
            return;
        }
        String text = reason == null || reason.isBlank() ? null : reason.trim();
        profileReportRepository.save(new ProfileReport(user.getId(), viewerId, text));
        log.warn(
                "Profile reported (moderation): profile={} reports={}",
                user.getId(),
                profileReportRepository.countByReportedId(user.getId()));
    }

    /**
     * Unlocked achievements, body tracking left out: a badge about weighing oneself stays private.
     * The starter achievements (GYM-243) stay private too: they only drive the « Défi de démarrage ».
     */
    private List<PublicBadgeResponse> badges(UUID userId) {
        return achievementService.getAchievements(userId).stream()
                .filter(AchievementResponse::unlocked)
                .filter(a -> a.category() != AchievementCategory.BODY_TRACKING)
                .filter(a -> a.category() != AchievementCategory.STARTER)
                .map(a -> new PublicBadgeResponse(a.code(), a.category(), a.tier(), a.threshold()))
                .toList();
    }

    /** A completed profile by user name, unless one of the two accounts blocked the other. */
    private User requireVisibleUser(UUID viewerId, String username) {
        return userRepository
                .findByDisplayNameIgnoreCase(username == null ? "" : username.trim())
                .filter(User::isProfileComplete)
                .filter(found -> !followService.isBlockedBetween(viewerId, found.getId()))
                .orElseThrow(() -> new ResourceNotFoundException("Profile not found"));
    }

    private PublicProfileSettingsResponse toSettings(User user) {
        return new PublicProfileSettingsResponse(
                user.isPublicProfile(),
                user.isPublicShowSessions(),
                user.isPublicShowRecords(),
                user.isPublicShowMuscles(),
                user.isShareSessionsByDefault(),
                user.getDefaultPostVisibility());
    }

    private User requireUser(UUID userId) {
        return userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
