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

export const subscriptionService = {
  getCurrent: () => apiClient.get<Subscription>("/subscriptions/me"),
  changeSubscription: (type: SubscriptionType) => apiClient.put<Subscription>("/subscriptions/me", { type }),
  getHistory: () => apiClient.get<Page<Subscription>>("/subscriptions/me/history"),
};
