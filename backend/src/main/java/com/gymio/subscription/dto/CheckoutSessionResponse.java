package com.gymio.subscription.dto;

/** URL of a Stripe Checkout Session the client should open to upgrade to PREMIUM. */
public record CheckoutSessionResponse(String url) {}
