package com.gymio.notification;

import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.client.ClientHttpRequestFactories;
import org.springframework.boot.web.client.ClientHttpRequestFactorySettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.RestClient;

/**
 * Picks the real providers only when their credentials are present, so dev and tests run with
 * the logging fallbacks and no network access.
 */
@Configuration
@EnableConfigurationProperties(NotificationProperties.class)
public class NotificationConfig {

    private static final Logger log = LoggerFactory.getLogger(NotificationConfig.class);
    private static final Duration TIMEOUT = Duration.ofSeconds(10);

    @Bean
    public EmailSender emailSender(RestClient.Builder restClientBuilder, NotificationProperties properties) {
        NotificationProperties.Resend resend = properties.resend();
        if (!resend.configured()) {
            log.warn("RESEND_API_KEY not set: e-mails are logged, not sent.");
            return new LoggingEmailSender();
        }
        RestClient restClient = restClientBuilder
                .clone()
                .baseUrl("https://api.resend.com")
                .defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + resend.apiKey())
                .requestFactory(ClientHttpRequestFactories.get(requestSettings()))
                .build();
        return new ResendEmailSender(restClient, resend.from());
    }

    @Bean
    public SmsVerifier smsVerifier(RestClient.Builder restClientBuilder, NotificationProperties properties) {
        NotificationProperties.Twilio twilio = properties.twilio();
        if (!twilio.configured()) {
            if (properties.smsDevCode().isEmpty()) {
                log.warn("Twilio Verify not configured: SMS phone verification is unavailable.");
            }
            return new DevSmsVerifier(properties.smsDevCode());
        }
        RestClient restClient = restClientBuilder
                .clone()
                .baseUrl("https://verify.twilio.com")
                .defaultHeaders(headers -> headers.setBasicAuth(twilio.accountSid(), twilio.authToken()))
                .requestFactory(ClientHttpRequestFactories.get(requestSettings()))
                .build();
        return new TwilioVerifySmsVerifier(restClient, twilio.verifyServiceSid());
    }

    private static ClientHttpRequestFactorySettings requestSettings() {
        return ClientHttpRequestFactorySettings.DEFAULTS.withConnectTimeout(TIMEOUT).withReadTimeout(TIMEOUT);
    }
}
