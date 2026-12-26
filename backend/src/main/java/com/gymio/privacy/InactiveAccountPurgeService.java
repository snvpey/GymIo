package com.gymio.privacy;

import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Inactive account purge (KAN-108).
 *
 * <ol>
 *   <li>inactive for {@code retention - noticePeriod} and not warned yet: the notice is sent once
 *       and its date stored;</li>
 *   <li>inactive for {@code retention} AND warned at least {@code noticePeriod} ago: the account is
 *       deleted through the same path as a user-requested deletion.</li>
 * </ol>
 *
 * Any activity clears the notice ({@code UserRepository.touchLastActive}), so the cycle restarts.
 * Excluded accounts (demo) are never warned nor deleted.
 */
@Service
public class InactiveAccountPurgeService {

    private static final Logger log = LoggerFactory.getLogger(InactiveAccountPurgeService.class);

    private final InactiveAccountProperties properties;
    private final UserRepository userRepository;
    private final NotificationSender notificationSender;
    private final PrivacyService privacyService;
    private final Clock clock;

    @Autowired
    public InactiveAccountPurgeService(
            InactiveAccountProperties properties,
            UserRepository userRepository,
            NotificationSender notificationSender,
            PrivacyService privacyService) {
        this(properties, userRepository, notificationSender, privacyService, Clock.systemUTC());
    }

    InactiveAccountPurgeService(
            InactiveAccountProperties properties,
            UserRepository userRepository,
            NotificationSender notificationSender,
            PrivacyService privacyService,
            Clock clock) {
        this.properties = properties;
        this.userRepository = userRepository;
        this.notificationSender = notificationSender;
        this.privacyService = privacyService;
        this.clock = clock;
    }

    public record Result(int noticesSent, int accountsDeleted) {}

    @Transactional
    public Result run() {
        Instant now = clock.instant();
        Instant deletionCutoff = now.minus(properties.retention());
        Instant noticeCutoff = deletionCutoff.plus(properties.noticePeriod());

        int noticesSent = 0;
        for (User user : userRepository.findByLastActiveAtBeforeAndInactivityNoticeSentAtIsNullAndDemoAccountFalse(noticeCutoff)) {
            if (properties.isExcluded(user.getEmail())) {
                continue;
            }
            notificationSender.sendInactivityNotice(user, plannedDeletion(user, now));
            user.setInactivityNoticeSentAt(now);
            noticesSent++;
        }

        int deleted = 0;
        List<User> toDelete = userRepository.findByLastActiveAtBeforeAndInactivityNoticeSentAtBeforeAndDemoAccountFalse(
                deletionCutoff, now.minus(properties.noticePeriod()).plusNanos(1));
        for (User user : toDelete) {
            if (properties.isExcluded(user.getEmail())) {
                continue;
            }
            privacyService.deleteInactiveAccount(user.getId());
            deleted++;
        }

        if (noticesSent > 0 || deleted > 0) {
            log.info("Inactive account purge: {} notice(s) sent, {} account(s) deleted", noticesSent, deleted);
        }
        return new Result(noticesSent, deleted);
    }

    private Instant plannedDeletion(User user, Instant now) {
        Instant byInactivity = user.getLastActiveAt().plus(properties.retention());
        Instant byNotice = now.plus(properties.noticePeriod());
        return byInactivity.isAfter(byNotice) ? byInactivity : byNotice;
    }
}
