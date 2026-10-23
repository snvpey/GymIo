package com.gymio.privacy;

import com.gymio.user.User;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Default {@link NotificationSender}: logs only, registered by {@link InactiveAccountConfig}. */
public class LoggingNotificationSender implements NotificationSender {

    private static final Logger log = LoggerFactory.getLogger(LoggingNotificationSender.class);

    @Override
    public void sendInactivityNotice(User user, Instant plannedDeletion) {
        // No e-mail address in the log line: the user id is enough to trace it.
        log.info("Inactivity notice for user {} (deletion planned on or after {}). No e-mail provider configured.",
                user.getId(), plannedDeletion);
    }
}
