package com.gymio.notification;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param appBaseUrl base of the links sent by e-mail. Defaults to the iOS app deep link
 *     (gymio://app, giving gymio://app/verify-email?token=...). An https URL also works if a web
 *     page or Universal Links handle the same paths.
 * @param resend Resend settings; an empty API key selects {@link LoggingEmailSender}
 * @param twilio Twilio Verify settings; incomplete credentials select {@link DevSmsVerifier}
 * @param smsDevCode fixed code accepted by {@link DevSmsVerifier} (dev only, empty elsewhere)
 */
@ConfigurationProperties(prefix = "gymio.notification")
public record NotificationProperties(String appBaseUrl, Resend resend, Twilio twilio, String smsDevCode) {

    /** Custom URL scheme of the iOS app ("scheme" in frontend/app.json). */
    public static final String DEFAULT_APP_BASE_URL = "gymio://app";

    public NotificationProperties {
        appBaseUrl = appBaseUrl == null || appBaseUrl.isBlank()
                ? DEFAULT_APP_BASE_URL
                // Trailing slashes dropped, but never the "//" of a bare scheme like "gymio://".
                : appBaseUrl.trim().replaceAll("(?<=[^/:])/+$", "");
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
