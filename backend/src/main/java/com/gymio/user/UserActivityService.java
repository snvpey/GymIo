package com.gymio.user;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Keeps {@code users.last_active_at} current for the inactive account purge (KAN-108).
 *
 * <p>Called on login, register and {@code /api/auth/me} (sent by the app at every start, tokens
 * last 90 days so login alone would miss active users). At most one write per day per user.
 * Runs in its own transaction and never throws: activity tracking must not break a login.
 */
@Service
public class UserActivityService {

    static final Duration WRITE_INTERVAL = Duration.ofDays(1);

    private static final Logger log = LoggerFactory.getLogger(UserActivityService.class);

    private final UserRepository userRepository;
    private final Clock clock;

    @Autowired
    public UserActivityService(UserRepository userRepository) {
        this(userRepository, Clock.systemUTC());
    }

    UserActivityService(UserRepository userRepository, Clock clock) {
        this.userRepository = userRepository;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordActivity(UUID userId) {
        try {
            Instant now = clock.instant();
            userRepository.touchLastActive(userId, now, now.minus(WRITE_INTERVAL));
        } catch (RuntimeException e) {
            log.warn("Could not record activity for user {}", userId, e);
        }
    }
}
