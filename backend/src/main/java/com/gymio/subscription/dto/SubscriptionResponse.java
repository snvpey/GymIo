package com.gymio.subscription.dto;

import com.gymio.common.enums.SubscriptionType;
import com.gymio.subscription.Subscription;
import java.time.Instant;
import java.util.UUID;

public record SubscriptionResponse(UUID id, SubscriptionType type, Instant startDate, Instant endDate) {

    public static SubscriptionResponse from(Subscription subscription) {
        return new SubscriptionResponse(
                subscription.getId(), subscription.getType(), subscription.getStartDate(), subscription.getEndDate());
    }
}
