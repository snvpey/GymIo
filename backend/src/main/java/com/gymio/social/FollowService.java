package com.gymio.social;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.social.dto.FollowStateResponse;
import com.gymio.social.dto.ProfileSummaryResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.util.List;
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

    private final UserRepository userRepository;
    private final FollowRepository followRepository;
    private final UserBlockRepository userBlockRepository;

    public FollowService(
            UserRepository userRepository, FollowRepository followRepository, UserBlockRepository userBlockRepository) {
        this.userRepository = userRepository;
        this.followRepository = followRepository;
        this.userBlockRepository = userBlockRepository;
    }

    @Transactional
    public FollowStateResponse follow(UUID viewerId, String username) {
        User target = requireVisibleTarget(viewerId, username);
        Follow follow = followRepository
                .findByFollowerIdAndFollowedId(viewerId, target.getId())
                .orElseGet(() -> followRepository.save(new Follow(
                        viewerId,
                        target.getId(),
                        target.isPublicProfile() ? FollowStatus.ACCEPTED : FollowStatus.PENDING)));
        return new FollowStateResponse(toRelation(follow));
    }

    /** Stops following, or cancels a request not accepted yet. */
    @Transactional
    public void unfollow(UUID viewerId, String username) {
        User target = requireUser(username);
        followRepository.deletePair(viewerId, target.getId());
    }

    @Transactional
    public void acceptRequest(UUID viewerId, String username) {
        User requester = requireUser(username);
        Follow follow = followRepository
                .findByFollowerIdAndFollowedId(requester.getId(), viewerId)
                .filter(f -> f.getStatus() == FollowStatus.PENDING)
                .orElseThrow(() -> new ResourceNotFoundException("Follow request not found"));
        follow.accept();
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
        followRepository.deletePair(follower.getId(), viewerId);
    }

    @Transactional
    public void block(UUID viewerId, String username) {
        User target = requireUser(username);
        requireNotSelf(viewerId, target);
        followRepository.deletePair(viewerId, target.getId());
        followRepository.deletePair(target.getId(), viewerId);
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
                .map(user -> new ProfileSummaryResponse(user.getDisplayName(), user.getAvatarUrl()))
                .toList();
    }
}
