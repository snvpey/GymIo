package com.gymio.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import com.gymio.notification.EmailMessage;
import com.gymio.notification.EmailSender;
import com.gymio.notification.NotificationProperties;
import com.gymio.user.User;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.support.ResourceBundleMessageSource;

class EmailNotificationSenderTest {

    @Test
    void inactivityNotice_isSentByEmailWithTheDeletionDateAndAppLink() {
        EmailSender emailSender = mock(EmailSender.class);
        ResourceBundleMessageSource messages = new ResourceBundleMessageSource();
        messages.setBasename("i18n/messages");
        messages.setDefaultEncoding("UTF-8");
        NotificationProperties properties = new NotificationProperties("https://gymio-app.vercel.app", null, null, null);
        User user = new User();
        user.setEmail("alexis@example.com");
        user.setFirstName("Alexis");

        new EmailNotificationSender(emailSender, messages, properties)
                .sendInactivityNotice(user, Instant.parse("2026-12-06T10:00:00Z"));

        ArgumentCaptor<EmailMessage> sent = ArgumentCaptor.forClass(EmailMessage.class);
        verify(emailSender).send(sent.capture());
        assertThat(sent.getValue().to()).isEqualTo("alexis@example.com");
        assertThat(sent.getValue().subject()).contains("supprimé");
        assertThat(sent.getValue().text()).contains("Bonjour Alexis", "6 décembre 2026", "https://gymio-app.vercel.app");
        assertThat(sent.getValue().html()).contains("href=\"https://gymio-app.vercel.app\"");
    }
}
