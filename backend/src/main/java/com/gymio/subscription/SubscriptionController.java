package com.gymio.subscription;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.subscription.dto.ChangeSubscriptionRequest;
import com.gymio.subscription.dto.SubscriptionResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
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

    @PutMapping
    public SubscriptionResponse changeSubscription(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody ChangeSubscriptionRequest request) {
        return subscriptionService.changeSubscription(authenticatedUser.id(), request.type());
    }

    @GetMapping("/history")
    public Page<SubscriptionResponse> getHistory(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @PageableDefault(size = 20) Pageable pageable) {
        return subscriptionService.getHistory(authenticatedUser.id(), pageable);
    }
}
