package com.gymio.auth.verification;

import com.gymio.notification.EmailMessage;
import com.gymio.notification.NotificationProperties;
import com.gymio.user.User;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.springframework.context.MessageSource;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

/**
 * Builds the confirmation and reset e-mails. Texts come from messages_fr.properties (mail.*), the
 * links open the iOS app (gymio://app/verify-email?token=...), which calls the API with the token.
 */
@Component
public class AccountEmails {

    private static final Locale LOCALE = Locale.FRENCH;

    private final MessageSource messages;
    private final NotificationProperties properties;

    public AccountEmails(MessageSource messages, NotificationProperties properties) {
        this.messages = messages;
        this.properties = properties;
    }

    public EmailMessage emailVerification(User user, String rawToken) {
        return build(user, "mail.verify", link("/verify-email", rawToken), AccountTokenPurpose.EMAIL_VERIFICATION);
    }

    public EmailMessage passwordReset(User user, String rawToken) {
        return build(user, "mail.reset", link("/reset-password", rawToken), AccountTokenPurpose.PASSWORD_RESET);
    }

    String link(String path, String rawToken) {
        return properties.appBaseUrl() + path + "?token=" + URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
    }

    private EmailMessage build(User user, String prefix, String link, AccountTokenPurpose purpose) {
        String name = user.getFirstName() != null && !user.getFirstName().isBlank()
                ? user.getFirstName()
                : user.getDisplayName();
        long hours = purpose.validity().toHours();
        String subject = msg(prefix + ".subject");
        String greeting = msg("mail.greeting", name);
        String intro = msg(prefix + ".intro");
        String button = msg(prefix + ".button");
        String expiry = msg(prefix + ".expiry", hours);
        String ignore = msg(prefix + ".ignore");
        String signature = msg("mail.signature");

        String text = greeting + "\n\n" + intro + "\n\n" + link + "\n\n" + expiry + "\n" + ignore + "\n\n" + signature;
        String html = """
                <!DOCTYPE html>
                <html lang="fr"><body style="margin:0;padding:0;background:#f2f2f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c1c1e;">
                <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background:#f2f2f7;padding:32px 16px;">
                <tr><td align="center">
                <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;padding:32px;">
                <tr><td style="font-size:22px;font-weight:700;padding-bottom:24px;">GymIo</td></tr>
                <tr><td style="font-size:16px;line-height:1.5;padding-bottom:12px;">%s</td></tr>
                <tr><td style="font-size:16px;line-height:1.5;padding-bottom:24px;">%s</td></tr>
                <tr><td style="padding-bottom:24px;"><a href="%s" style="display:inline-block;background:#000000;color:#ffffff;text-decoration:none;font-weight:600;font-size:16px;padding:14px 24px;border-radius:12px;">%s</a></td></tr>
                <tr><td style="font-size:13px;line-height:1.5;color:#6e6e73;padding-bottom:8px;">%s %s</td></tr>
                <tr><td style="font-size:12px;line-height:1.5;color:#8e8e93;word-break:break-all;padding-bottom:24px;">%s</td></tr>
                <tr><td style="font-size:14px;color:#6e6e73;">%s</td></tr>
                </table>
                </td></tr>
                </table>
                </body></html>
                """.formatted(
                        esc(greeting),
                        esc(intro),
                        esc(link),
                        esc(button),
                        esc(expiry),
                        esc(ignore),
                        esc(link),
                        esc(signature));
        return new EmailMessage(user.getEmail(), subject, html, text);
    }

    private String msg(String code, Object... args) {
        return messages.getMessage(code, args, LOCALE);
    }

    private static String esc(String value) {
        return HtmlUtils.htmlEscape(value, StandardCharsets.UTF_8.name());
    }
}
