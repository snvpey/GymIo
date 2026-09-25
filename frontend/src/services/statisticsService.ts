import { apiClient } from "./apiClient";

export interface MuscleStatistics {
  muscleCode: string;
  muscleName: string;
  sessionsCount: number;
  setsCount: number;
  weightedVolumeKg: number;
}

export const statisticsService = {
  // sinceDays restricts the analysis to sessions started in the last N days (the Évolution tab's
  // "3 muscles les plus ciblés ces 30 derniers jours" card passes 30) - omitted, it's all-time.
  getMuscleStatistics: (sinceDays?: number) =>
    apiClient.get<MuscleStatistics[]>(`/statistics/muscles${sinceDays != null ? `?sinceDays=${sinceDays}` : ""}`),
};
