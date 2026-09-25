package com.gymio.subscription;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * All fields default to blank (see application.yml) so the app still boots without Stripe
 * configured — {@link SubscriptionService} checks {@link #isConfigured()} and fails with a clear
 * {@code BusinessRuleException} rather than the app crashing at startup or Stripe calls failing
 * with a cryptic 401.
 */
@ConfigurationProperties(prefix = "gymio.stripe")
public record StripeProperties(
        String secretKey, String webhookSecret, String premiumPriceId, String successUrl, String cancelUrl) {

    public boolean isConfigured() {
        return notBlank(secretKey) && notBlank(premiumPriceId) && notBlank(successUrl) && notBlank(cancelUrl);
    }

    private static boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }
}
