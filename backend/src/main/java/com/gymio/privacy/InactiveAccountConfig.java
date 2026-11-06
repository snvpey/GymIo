package com.gymio.privacy;

import com.gymio.notification.EmailSender;
import com.gymio.notification.NotificationProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.MessageSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableScheduling
@EnableConfigurationProperties(InactiveAccountProperties.class)
public class InactiveAccountConfig {

    /** The inactivity notice goes out by e-mail; EmailSender itself only logs when Resend is not set up. */
    @Bean
    @ConditionalOnMissingBean(NotificationSender.class)
    NotificationSender emailNotificationSender(
            EmailSender emailSender, MessageSource messageSource, NotificationProperties notificationProperties) {
        return new EmailNotificationSender(emailSender, messageSource, notificationProperties);
    }
}
