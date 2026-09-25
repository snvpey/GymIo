package com.gymio.subscription.dto;

import com.gymio.common.enums.SubscriptionType;
import jakarta.validation.constraints.NotNull;

public record ChangeSubscriptionRequest(@NotNull SubscriptionType type) {}
