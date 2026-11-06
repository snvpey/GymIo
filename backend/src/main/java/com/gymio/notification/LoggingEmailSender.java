package com.gymio.notification;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Fallback used when no Resend API key is configured (dev, tests). Logs the subject and the
 * plain-text body so a developer can copy the confirmation or reset link from the console.
 * The recipient address is not logged.
 */
public class LoggingEmailSender implements EmailSender {

    private static final Logger log = LoggerFactory.getLogger(LoggingEmailSender.class);

    @Override
    public boolean send(EmailMessage message) {
        log.info("E-mail not sent (no RESEND_API_KEY configured). Subject: {}\n{}", message.subject(), message.text());
        return true;
    }
}
