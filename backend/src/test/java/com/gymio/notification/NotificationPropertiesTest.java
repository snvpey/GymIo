package com.gymio.notification;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class NotificationPropertiesTest {

    @Test
    void defaults_whenNothingConfigured() {
        NotificationProperties properties = new NotificationProperties(null, null, null, null);

        assertThat(properties.appBaseUrl()).isEqualTo("gymio://app");
        assertThat(properties.resend().configured()).isFalse();
        assertThat(properties.resend().from()).isEqualTo("GymIo <onboarding@resend.dev>");
        assertThat(properties.twilio().configured()).isFalse();
        assertThat(properties.smsDevCode()).isEmpty();
    }

    @Test
    void trailingSlashRemovedFromBaseUrl_andTwilioNeedsAllThreeValues() {
        NotificationProperties properties = new NotificationProperties(
                "https://gymio-app.vercel.app/",
                new NotificationProperties.Resend("re_123", null),
                new NotificationProperties.Twilio("AC1", "token", " "),
                null);

        assertThat(properties.appBaseUrl()).isEqualTo("https://gymio-app.vercel.app");
        assertThat(properties.resend().configured()).isTrue();
        assertThat(properties.twilio().configured()).isFalse();
    }

    @Test
    void deepLinkBase_keepsTheSchemeSeparator() {
        assertThat(new NotificationProperties("gymio://app/", null, null, null).appBaseUrl()).isEqualTo("gymio://app");
        assertThat(new NotificationProperties("gymio://", null, null, null).appBaseUrl()).isEqualTo("gymio://");
    }
}
