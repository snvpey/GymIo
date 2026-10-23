package com.gymio.privacy;

import com.gymio.user.User;
import java.time.Instant;

/**
 * Outgoing user notifications. The e-mail provider is not chosen yet (KAN-108), so the only
 * implementation logs; a real one replaces {@link LoggingNotificationSender} by declaring its own
 * bean.
 */
public interface NotificationSender {

    void sendInactivityNotice(User user, Instant plannedDeletion);
}
