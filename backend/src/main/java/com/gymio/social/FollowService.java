package com.gymio.social;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.social.dto.FollowStateResponse;
import com.gymio.social.dto.FollowStatsResponse;
import com.gymio.social.dto.ProfileSummaryResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Follows, follow requests and blocks (GYM-166). A public account is followed directly, a private
 * one gets a request it accepts or declines. A block removes the follows both ways and hides each
 * account from the other: to the blocked user, the blocker simply looks like it does not exist.
 */
@Service
public class FollowService {

    /** Window of the change shown next to the followers and follows counts (GYM-214). */
    static final int CHANGE_WINDOW_DAYS = 7;

    private final UserRepository userRepository;
    private final FollowRepository followRepository;
    private final UserBlockRepository userBlockRepository;
    private final FollowEventRepository followEventRepository;
    private final SessionKudosRepository sessionKudosRepository;
    private final PostKudosRepository postKudosRepository;

    public FollowService(
            UserRepository userRepository,
            FollowRepository followRepository,
            UserBlockRepository userBlockRepository,
            FollowEventRepository followEventRepository,
            SessionKudosRepository sessionKudosRepository,
            PostKudosRepository postKudosRepository) {
        this.userRepository = userRepository;
        this.followRepository = followRepository;
        this.userBlockRepository = userBlockRepository;
        this.followEventRepository = followEventRepository;
        this.sessionKudosRepository = sessionKudosRepository;
        this.postKudosRepository = postKudosRepository;
    }

    @Transactional
    public FollowStateResponse follow(UUID viewerId, String username) {
        User target = requireVisibleTarget(viewerId, username);
        Optional<Follow> existing = followRepository.findByFollowerIdAndFollowedId(viewerId, target.getId());
        if (existing.isPresent()) {
            return new FollowStateResponse(toRelation(existing.get()));
        }
        Follow follow = followRepository.save(new Follow(
                viewerId, target.getId(), target.isPublicProfile() ? FollowStatus.ACCEPTED : FollowStatus.PENDING));
        if (follow.getStatus() == FollowStatus.ACCEPTED) {
            recordEvent(viewerId, target.getId(), FollowEventType.FOLLOWED);
        }
        return new FollowStateResponse(toRelation(follow));
    }

    /** Stops following, or cancels a request not accepted yet. */
    @Transactional
    public void unfollow(UUID viewerId, String username) {
        User target = requireUser(username);
        removeFollow(viewerId, target.getId());
    }

    @Transactional
    public void acceptRequest(UUID viewerId, String username) {
        User requester = requireUser(username);
        Follow follow = followRepository
                .findByFollowerIdAndFollowedId(requester.getId(), viewerId)
                .filter(f -> f.getStatus() == FollowStatus.PENDING)
                .orElseThrow(() -> new ResourceNotFoundException("Follow request not found"));
        follow.accept();
        recordEvent(requester.getId(), viewerId, FollowEventType.FOLLOWED);
    }

    /** Accepts every pending request to {@code userId}, used when the profile goes public. */
    @Transactional
    public void acceptAllPending(UUID userId) {
        List<UUID> requesters = followRepository.findFollowerIds(userId, FollowStatus.PENDING);
        followRepository.acceptAllPending(userId, FollowStatus.ACCEPTED, FollowStatus.PENDING, Instant.now());
        requesters.forEach(requesterId -> recordEvent(requesterId, userId, FollowEventType.FOLLOWED));
    }

    @Transactional
    public void declineRequest(UUID viewerId, String username) {
        User requester = requireUser(username);
        followRepository
                .findByFollowerIdAndFollowedId(requester.getId(), viewerId)
                .filter(f -> f.getStatus() == FollowStatus.PENDING)
                .ifPresent(followRepository::delete);
    }

    @Transactional
    public void removeFollower(UUID viewerId, String username) {
        User follower = requireUser(username);
        removeFollow(follower.getId(), viewerId);
    }

    @Transactional
    public void block(UUID viewerId, String username) {
        User target = requireUser(username);
        requireNotSelf(viewerId, target);
        removeFollow(viewerId, target.getId());
        removeFollow(target.getId(), viewerId);
        if (!userBlockRepository.existsByBlockerIdAndBlockedId(viewerId, target.getId())) {
            userBlockRepository.save(new UserBlock(viewerId, target.getId()));
        }
    }

    @Transactional
    public void unblock(UUID viewerId, String username) {
        User target = requireUser(username);
        userBlockRepository.deletePair(viewerId, target.getId());
    }

    @Transactional(readOnly = true)
    public List<ProfileSummaryResponse> followers(UUID viewerId) {
        return summaries(followRepository.findFollowers(viewerId, FollowStatus.ACCEPTED));
    }

    @Transactional(readOnly = true)
    public List<ProfileSummaryResponse> following(UUID viewerId) {
        return summaries(followRepository.findFollowing(viewerId, FollowStatus.ACCEPTED));
    }

    /** Requests received and not answered yet. */
    @Transactional(readOnly = true)
    public List<ProfileSummaryResponse> pendingRequests(UUID viewerId) {
        return summaries(followRepository.findFollowers(viewerId, FollowStatus.PENDING));
    }

    @Transactional(readOnly = true)
    public List<ProfileSummaryResponse> blocked(UUID viewerId) {
        return summaries(userBlockRepository.findBlockedUsers(viewerId));
    }

    /**
     * Counts of accepted followers and follows, and their change over the last
     * {@link #CHANGE_WINDOW_DAYS} days (GYM-214): follows gained minus follows lost. GYM-235 adds
     * the « Bravo » received from others on the user's sessions and posts.
     */
    @Transactional(readOnly = true)
    public FollowStatsResponse stats(UUID userId) {
        Instant since = Instant.now().minus(CHANGE_WINDOW_DAYS, ChronoUnit.DAYS);
        long followersChange = followEventRepository.countOnFollowers(userId, FollowEventType.FOLLOWED, since)
                - followEventRepository.countOnFollowers(userId, FollowEventType.UNFOLLOWED, since);
        long followingChange = followEventRepository.countOnFollowing(userId, FollowEventType.FOLLOWED, since)
                - followEventRepository.countOnFollowing(userId, FollowEventType.UNFOLLOWED, since);
        return new FollowStatsResponse(
                followRepository.countByFollowedIdAndStatus(userId, FollowStatus.ACCEPTED),
                followRepository.countByFollowerIdAndStatus(userId, FollowStatus.ACCEPTED),
                followersChange,
                followingChange,
                CHANGE_WINDOW_DAYS,
                kudosReceived(userId));
    }

    /** GYM-235: « Bravo » given by others on the sessions and posts of {@code userId}. */
    @Transactional(readOnly = true)
    public long kudosReceived(UUID userId) {
        return sessionKudosRepository.countReceived(userId) + postKudosRepository.countReceived(userId);
    }

    /** Relation of {@code viewerId} toward {@code target}, for the profile page. */
    @Transactional(readOnly = true)
    public ViewerRelation relation(UUID viewerId, User target) {
        if (viewerId.equals(target.getId())) {
            return ViewerRelation.SELF;
        }
        return followRepository
                .findByFollowerIdAndFollowedId(viewerId, target.getId())
                .map(FollowService::toRelation)
                .orElse(ViewerRelation.NONE);
    }

    @Transactional(readOnly = true)
    public boolean isBlockedBetween(UUID a, UUID b) {
        return !a.equals(b) && userBlockRepository.existsBetween(a, b);
    }

    /** Deletes the follow, and records the unfollow when it had been accepted (a request leaves no trace). */
    private void removeFollow(UUID followerId, UUID followedId) {
        boolean wasAccepted = followRepository
                .findByFollowerIdAndFollowedId(followerId, followedId)
                .map(follow -> follow.getStatus() == FollowStatus.ACCEPTED)
                .orElse(false);
        followRepository.deletePair(followerId, followedId);
        if (wasAccepted) {
            recordEvent(followerId, followedId, FollowEventType.UNFOLLOWED);
        }
    }

    private void recordEvent(UUID followerId, UUID followedId, FollowEventType type) {
        followEventRepository.save(new FollowEvent(followerId, followedId, type));
    }

    private static ViewerRelation toRelation(Follow follow) {
        return follow.getStatus() == FollowStatus.ACCEPTED ? ViewerRelation.FOLLOWING : ViewerRelation.REQUESTED;
    }

    /** Target of a follow: exists, is not the viewer, and neither blocked the other. */
    private User requireVisibleTarget(UUID viewerId, String username) {
        User target = requireUser(username);
        requireNotSelf(viewerId, target);
        if (userBlockRepository.existsBetween(viewerId, target.getId())) {
            throw new ResourceNotFoundException("Profile not found");
        }
        return target;
    }

    private void requireNotSelf(UUID viewerId, User target) {
        if (viewerId.equals(target.getId())) {
            throw new BusinessRuleException("social.self", "You cannot follow or block yourself");
        }
    }

    private User requireUser(String username) {
        return userRepository
                .findByDisplayNameIgnoreCase(username == null ? "" : username.trim())
                .filter(User::isProfileComplete)
                .orElseThrow(() -> new ResourceNotFoundException("Profile not found"));
    }

    private static List<ProfileSummaryResponse> summaries(List<User> users) {
        return users.stream()
                .map(user -> new ProfileSummaryResponse(user.getDisplayName(), user.getAvatarUrl(), user.isDemoAccount()))
                .toList();
    }
}
