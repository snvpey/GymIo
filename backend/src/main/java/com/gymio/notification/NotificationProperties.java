package com.gymio.notification;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param appBaseUrl public URL of the web app, used to build the links sent by e-mail
 * @param resend Resend settings; an empty API key selects {@link LoggingEmailSender}
 * @param twilio Twilio Verify settings; incomplete credentials select {@link DevSmsVerifier}
 * @param smsDevCode fixed code accepted by {@link DevSmsVerifier} (dev only, empty elsewhere)
 */
@ConfigurationProperties(prefix = "gymio.notification")
public record NotificationProperties(String appBaseUrl, Resend resend, Twilio twilio, String smsDevCode) {

    public NotificationProperties {
        appBaseUrl = appBaseUrl == null || appBaseUrl.isBlank()
                ? "http://localhost:8081"
                : appBaseUrl.trim().replaceAll("/+$", "");
        resend = resend == null ? new Resend(null, null) : resend;
        twilio = twilio == null ? new Twilio(null, null, null) : twilio;
        smsDevCode = smsDevCode == null ? "" : smsDevCode.trim();
    }

    /** @param from sender, must use a domain verified in Resend (onboarding@resend.dev for tests) */
    public record Resend(String apiKey, String from) {

        public Resend {
            apiKey = apiKey == null ? "" : apiKey.trim();
            from = from == null || from.isBlank() ? "GymIo <onboarding@resend.dev>" : from.trim();
        }

        public boolean configured() {
            return !apiKey.isEmpty();
        }
    }

    public record Twilio(String accountSid, String authToken, String verifyServiceSid) {

        public Twilio {
            accountSid = accountSid == null ? "" : accountSid.trim();
            authToken = authToken == null ? "" : authToken.trim();
            verifyServiceSid = verifyServiceSid == null ? "" : verifyServiceSid.trim();
        }

        public boolean configured() {
            return !accountSid.isEmpty() && !authToken.isEmpty() && !verifyServiceSid.isEmpty();
        }
    }
}
