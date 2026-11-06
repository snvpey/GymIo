package com.gymio.notification;

/**
 * Sends a transactional e-mail. Implementations never throw: a provider failure is logged and
 * reported as {@code false}, so an outage at the e-mail provider never breaks a registration.
 */
public interface EmailSender {

    boolean send(EmailMessage message);
}
