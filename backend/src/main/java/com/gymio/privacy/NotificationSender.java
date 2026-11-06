package com.gymio.privacy;

import com.gymio.user.User;
import java.time.Instant;

/**
 * Outgoing user notifications (KAN-108). Implemented by {@link EmailNotificationSender}, which uses
 * the app's EmailSender (Resend, or logs only when no API key is configured).
 */
public interface NotificationSender {

    void sendInactivityNotice(User user, Instant plannedDeletion);
}
