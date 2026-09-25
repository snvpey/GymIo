package com.gymio.subscription;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Stripe calls this endpoint directly (see SecurityConfig.PUBLIC_PATHS - there is no user JWT on
 * this request, only the {@code Stripe-Signature} header, which {@link SubscriptionService}
 * verifies against the raw body before trusting anything in it).
 *
 * <p>The body is read raw via {@link HttpServletRequest} rather than a {@code @RequestBody} DTO on
 * purpose: Spring's Jackson message converter would otherwise parse (and thereby re-serialize) the
 * payload before the signature check ever runs, and Stripe's signature is computed over the exact
 * bytes it sent - any re-serialization breaks verification.
 */
@RestController
@RequestMapping("/api/webhooks/stripe")
public class StripeWebhookController {

    private final SubscriptionService subscriptionService;

    public StripeWebhookController(SubscriptionService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    @PostMapping
    public ResponseEntity<Void> handleWebhook(HttpServletRequest request, @RequestHeader("Stripe-Signature") String signature)
            throws IOException {
        String payload = new String(request.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        subscriptionService.handleWebhookEvent(payload, signature);
        return ResponseEntity.ok().build();
    }
}
