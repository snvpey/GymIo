package com.gymio.subscription;

import com.stripe.Stripe;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/**
 * Sets the Stripe SDK's static API key from configuration on startup. Deliberately does not fail
 * startup when unconfigured (dev/CI without Stripe keys must still boot) — only logs a warning;
 * {@link SubscriptionService} is what actually refuses Stripe-backed requests in that case.
 */
@Configuration
@EnableConfigurationProperties(StripeProperties.class)
public class StripeConfig {

    private static final Logger log = LoggerFactory.getLogger(StripeConfig.class);

    private final StripeProperties properties;

    public StripeConfig(StripeProperties properties) {
        this.properties = properties;
    }

    @PostConstruct
    void init() {
        if (properties.isConfigured()) {
            Stripe.apiKey = properties.secretKey();
        } else {
            log.warn(
                    "Stripe is not configured (GYMIO_STRIPE_* env vars) — subscription checkout/billing-portal"
                            + " endpoints will refuse requests until it is.");
        }
    }
}
