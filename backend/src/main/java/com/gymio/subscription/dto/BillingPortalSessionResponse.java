package com.gymio.subscription.dto;

/** URL of a Stripe Billing Portal Session the client should open to manage/cancel PREMIUM. */
public record BillingPortalSessionResponse(String url) {}
