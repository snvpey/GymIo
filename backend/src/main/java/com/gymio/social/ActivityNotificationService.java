package com.gymio.social;

import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.social.dto.ActivityNotificationResponse;
import com.gymio.social.dto.ActivityNotificationsResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * In-app notifications (GYM-200), next to the e-mail and SMS senders of the notification module:
 * nothing is stored, the list is read from the social data that already exists (follows received,
 * pending requests, kudos and comments on one's shared sessions) over the last
 * {@link #WINDOW_DAYS} days. Accounts blocked either way never appear. What arrived after the list
 * was last opened ({@code users.notifications_seen_at}) is unread. Mentions do not exist yet.
 */
@Service
public class ActivityNotificationService {

    static final int WINDOW_DAYS = 30;
    static final int MAX_ITEMS = 50;
    static final int EXCERPT_LENGTH = 80;

    static final String FOLLOWED = "FOLLOWED";
    static final String FOLLOW_REQUEST = "FOLLOW_REQUEST";
    static final String KUDOS = "KUDOS";
    static final String COMMENT = "COMMENT";

    private final UserRepository userRepository;
    private final FollowEventRepository followEventRepository;
    private final FollowRepository followRepository;
    private final SessionKudosRepository kudosRepository;
    private final SessionCommentRepository commentRepository;
    private final UserBlockRepository userBlockRepository;

    public ActivityNotificationService(
            UserRepository userRepository,
            FollowEventRepository followEventRepository,
            FollowRepository followRepository,
            SessionKudosRepository kudosRepository,
            SessionCommentRepository commentRepository,
            UserBlockRepository userBlockRepository) {
        this.userRepository = userRepository;
        this.followEventRepository = followEventRepository;
        this.followRepository = followRepository;
        this.kudosRepository = kudosRepository;
        this.commentRepository = commentRepository;
        this.userBlockRepository = userBlockRepository;
    }

    @Transactional(readOnly = true)
    public ActivityNotificationsResponse list(UUID userId) {
        User user = requireUser(userId);
        Instant since = Instant.now().minus(WINDOW_DAYS, ChronoUnit.DAYS);
        Pageable top = PageRequest.of(0, MAX_ITEMS);

        record Raw(String type, UUID actorId, Instant at, UUID sessionId, String excerpt) {}
        List<Raw> raw = new ArrayList<>();
        followEventRepository
                .findByFollowedIdAndTypeAndOccurredAtAfterOrderByOccurredAtDesc(userId, FollowEventType.FOLLOWED, since, top)
                .forEach(e -> raw.add(new Raw(FOLLOWED, e.getFollowerId(), e.getOccurredAt(), null, null)));
        // A request stays until it is answered, however old.
        followRepository.findByFollowedIdAndStatusOrderByCreatedAtDesc(userId, FollowStatus.PENDING)
                .forEach(f -> raw.add(new Raw(FOLLOW_REQUEST, f.getFollowerId(), f.getCreatedAt(), null, null)));
        kudosRepository.findReceived(userId, since, top)
                .forEach(k -> raw.add(new Raw(KUDOS, k.getUserId(), k.getCreatedAt(), k.getSessionId(), null)));
        commentRepository.findReceived(userId, since, top)
                .forEach(c -> raw.add(new Raw(COMMENT, c.getAuthorId(), c.getCreatedAt(), c.getSessionId(), excerpt(c.getBody()))));

        Set<UUID> hidden = new HashSet<>(userBlockRepository.findHiddenUserIds(userId));
        Set<UUID> actorIds = raw.stream().map(Raw::actorId).filter(id -> !hidden.contains(id)).collect(Collectors.toSet());
        Map<UUID, User> actors = actorIds.isEmpty()
                ? Map.of()
                : userRepository.findAllById(actorIds).stream().collect(Collectors.toMap(User::getId, Function.identity()));
        Instant seenAt = user.getNotificationsSeenAt();

        List<ActivityNotificationResponse> items = raw.stream()
                .filter(r -> actors.containsKey(r.actorId()))
                .sorted(Comparator.comparing(Raw::at).reversed())
                .limit(MAX_ITEMS)
                .map(r -> {
                    User actor = actors.get(r.actorId());
                    return new ActivityNotificationResponse(
                            r.type(),
                            actor.getDisplayName(),
                            actor.getAvatarUrl(),
                            r.at(),
                            r.sessionId(),
                            r.excerpt(),
                            seenAt == null || r.at().isAfter(seenAt));
                })
                .toList();
        long unread = items.stream().filter(ActivityNotificationResponse::unread).count();
        return new ActivityNotificationsResponse(items, unread);
    }

    @Transactional(readOnly = true)
    public long unreadCount(UUID userId) {
        return list(userId).unreadCount();
    }

    /** The list was opened: everything up to now is read. */
    @Transactional
    public void markSeen(UUID userId) {
        requireUser(userId).setNotificationsSeenAt(Instant.now());
    }

    static String excerpt(String body) {
        if (body == null) {
            return null;
        }
        String text = body.replaceAll("\\s+", " ").trim();
        return text.length() > EXCERPT_LENGTH ? text.substring(0, EXCERPT_LENGTH - 1).trim() + "…" : text;
    }

    private User requireUser(UUID userId) {
        return userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
