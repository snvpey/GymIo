import { apiClient } from "./apiClient";

export interface MuscleStatistics {
  muscleCode: string;
  muscleName: string;
  sessionsCount: number;
  setsCount: number;
  weightedVolumeKg: number;
}

export const statisticsService = {
  getMuscleStatistics: () => apiClient.get<MuscleStatistics[]>("/statistics/muscles"),
};
