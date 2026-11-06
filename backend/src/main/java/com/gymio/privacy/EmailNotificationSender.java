package com.gymio.privacy;

import com.gymio.notification.EmailMessage;
import com.gymio.notification.EmailSender;
import com.gymio.notification.NotificationProperties;
import com.gymio.user.User;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import org.springframework.context.MessageSource;
import org.springframework.web.util.HtmlUtils;

/**
 * KAN-108: the "your account will be deleted" notice, sent with the app's {@link EmailSender}
 * (Resend in prod, logged when no key is configured). Texts are mail.inactivity.* in
 * messages_fr.properties.
 */
public class EmailNotificationSender implements NotificationSender {

    private static final Locale LOCALE = Locale.FRENCH;
    private static final DateTimeFormatter DATE =
            DateTimeFormatter.ofPattern("d MMMM yyyy", LOCALE).withZone(ZoneId.of("Europe/Paris"));

    private final EmailSender emailSender;
    private final MessageSource messages;
    private final NotificationProperties properties;

    public EmailNotificationSender(EmailSender emailSender, MessageSource messages, NotificationProperties properties) {
        this.emailSender = emailSender;
        this.messages = messages;
        this.properties = properties;
    }

    @Override
    public void sendInactivityNotice(User user, Instant plannedDeletion) {
        String name = user.getFirstName() != null && !user.getFirstName().isBlank()
                ? user.getFirstName()
                : user.getDisplayName();
        String greeting = msg("mail.greeting", name);
        String intro = msg("mail.inactivity.intro", DATE.format(plannedDeletion));
        String action = msg("mail.inactivity.action");
        String signature = msg("mail.signature");
        String link = properties.appBaseUrl();

        String text = greeting + "\n\n" + intro + "\n\n" + action + "\n" + link + "\n\n" + signature;
        String html = "<!DOCTYPE html><html lang=\"fr\"><body style=\"font-family:-apple-system,Segoe UI,Roboto,"
                + "Helvetica,Arial,sans-serif;color:#1c1c1e;line-height:1.5;\">"
                + "<p>" + esc(greeting) + "</p>"
                + "<p>" + esc(intro) + "</p>"
                + "<p>" + esc(action) + " <a href=\"" + esc(link) + "\">" + esc(link) + "</a></p>"
                + "<p style=\"color:#6e6e73;\">" + esc(signature) + "</p>"
                + "</body></html>";
        emailSender.send(new EmailMessage(user.getEmail(), msg("mail.inactivity.subject"), html, text));
    }

    private String msg(String code, Object... args) {
        return messages.getMessage(code, args, LOCALE);
    }

    private static String esc(String value) {
        return HtmlUtils.htmlEscape(value, StandardCharsets.UTF_8.name());
    }
}
