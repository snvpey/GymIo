import { apiClient } from "./apiClient";

/**
 * GYM-215: Fonte, the GymIo currency. 10 per completed session, 5 per published note or article,
 * at most 50 a day, taken back when the session or the post is deleted.
 */
export interface FonteSummary {
  total: number;
  earnedToday: number;
  dailyCap: number;
}

export const FONTE_KEY = ["fonte", "me"];

export const fonteService = {
  getMine: () => apiClient.get<FonteSummary>("/fonte/me"),
};
