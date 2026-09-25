import { apiClient } from "./apiClient";

export type SubscriptionType = "FREE" | "PREMIUM";

export interface Subscription {
  id: string;
  type: SubscriptionType;
  startDate: string;
  endDate: string | null;
}

interface Page<T> {
  content: T[];
}

interface StripeSessionResponse {
  url: string;
}

export const subscriptionService = {
  getCurrent: () => apiClient.get<Subscription>("/subscriptions/me"),
  getHistory: () => apiClient.get<Page<Subscription>>("/subscriptions/me/history"),
  // Real Stripe Checkout — the backend creates the session server-side (price ID, success/cancel
  // URLs never leave the server) and hands back only the URL to open. There is no more raw
  // "changeSubscription(type)" PUT: PREMIUM can only be entered via a completed Stripe payment.
  createCheckoutSession: () => apiClient.post<StripeSessionResponse>("/subscriptions/me/checkout-session", {}),
  // Stripe's own hosted portal - lets an existing PREMIUM customer update payment methods or
  // cancel. Cancelling there is what actually stops billing; the webhook then syncs us back to FREE.
  createBillingPortalSession: () => apiClient.post<StripeSessionResponse>("/subscriptions/me/billing-portal-session", {}),
};
