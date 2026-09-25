package com.gymio.subscription;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.subscription.dto.BillingPortalSessionResponse;
import com.gymio.subscription.dto.CheckoutSessionResponse;
import com.gymio.subscription.dto.SubscriptionResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/subscriptions/me")
public class SubscriptionController {

    private final SubscriptionService subscriptionService;

    public SubscriptionController(SubscriptionService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    @GetMapping
    public SubscriptionResponse getCurrent(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return subscriptionService.getCurrent(authenticatedUser.id());
    }

    @GetMapping("/history")
    public Page<SubscriptionResponse> getHistory(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PageableDefault(size = 20) Pageable pageable) {
        return subscriptionService.getHistory(authenticatedUser.id(), pageable);
    }

    /** Starts a Stripe Checkout Session to upgrade to PREMIUM. The client opens the returned URL. */
    @PostMapping("/checkout-session")
    public CheckoutSessionResponse createCheckoutSession(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return subscriptionService.createCheckoutSession(authenticatedUser.id());
    }

    /** Opens Stripe's hosted Billing Portal, where an existing PREMIUM customer manages or cancels. */
    @PostMapping("/billing-portal-session")
    public BillingPortalSessionResponse createBillingPortalSession(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return subscriptionService.createBillingPortalSession(authenticatedUser.id());
    }
}
