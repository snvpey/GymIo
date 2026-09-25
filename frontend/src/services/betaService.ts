import { apiClient } from "./apiClient";

export interface ComparisonResult {
  yourValueKg: number | null;
  averageValueKg: number | null;
  sampleSize: number;
  segmentedBySex: boolean;
  sufficientData: boolean;
}

export interface InterExerciseEstimation {
  estimatedOneRepMaxKg: number | null;
  sourceExerciseCount: number;
  sufficientData: boolean;
}

export const betaService = {
  compare: (exerciseId: string) => apiClient.get<ComparisonResult>(`/beta/comparisons/exercises/${exerciseId}`),
  estimate: (targetExerciseId: string) =>
    apiClient.get<InterExerciseEstimation>(`/beta/estimations/exercises/${targetExerciseId}`),
};
