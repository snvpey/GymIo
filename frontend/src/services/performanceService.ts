import { apiClient } from "./apiClient";

export type ProgressionMetric =
  | "MAX_EXTERNAL_LOAD_KG"
  | "MAX_REPETITIONS"
  | "MAX_DURATION_SECONDS"
  | "VOLUME_EXTERNAL_LOAD_KG"
  | "VOLUME_TOTAL_ESTIMATED_KG"
  | "ESTIMATED_ONE_REP_MAX_KG";

export type ProgressionPeriod = "SEVEN_DAYS" | "THIRTY_DAYS" | "THREE_MONTHS" | "SIX_MONTHS" | "ONE_YEAR" | "ALL";

export interface LastPerformanceSet {
  repetitions: number | null;
  durationSeconds: number | null;
  externalLoadKg: number | null;
  bodyWeightAtSetKg: number | null;
  estimatedTotalLoadKg: number | null;
}

export interface LastPerformance {
  sessionStartedAt: string;
  sets: LastPerformanceSet[];
}

export interface PersonalRecords {
  maxExternalLoadKg: number | null;
  maxRepetitions: number | null;
  maxDurationSeconds: number | null;
  maxVolumeExternalLoadKg: number | null;
  maxVolumeTotalEstimatedKg: number | null;
  maxEstimatedOneRepMaxKg: number | null;
}

export interface ProgressionPoint {
  sessionStartedAt: string;
  value: number;
}

// Cross-exercise personal-records leaderboard ("The Vault"). Ranked by estimated 1RM, the
// only metric comparable across different exercises. An exercise with no weighted-reps sets
// never produces an entry, so an empty list here is honest, not a loading state.
export interface TopRecord {
  exerciseId: string;
  exerciseCode: string;
  exerciseName: string;
  estimatedOneRepMaxKg: number;
  achievedAt: string;
}

// Exercise the current user already has at least one recorded set for - backs the Évolution
// tab's exercise picker, which should only ever offer an exercise whose chart won't be empty.
export interface ExerciseWithData {
  exerciseId: string;
  exerciseCode: string;
  exerciseName: string;
}

// Level of the current user on one exercise (Besoin.txt section 9), computed by the backend
// from the best recorded performance. Always an estimate. `level` is null when it cannot be
// computed, `unavailableReason` is then a code translated on the client.
export type ExperienceLevelCode = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type ExerciseLevelBasis = "RELATIVE_STRENGTH" | "MAX_REPETITIONS" | "MAX_DURATION_SECONDS";
export type ExerciseLevelUnavailableReason = "NO_DATA" | "BODY_WEIGHT_REQUIRED";

export interface ExerciseLevel {
  exerciseId: string;
  exerciseCode: string;
  exerciseName: string;
  level: ExperienceLevelCode | null;
  basis: ExerciseLevelBasis | null;
  value: number | null;
  nextLevelThreshold: number | null;
  sessionCount: number;
  unavailableReason: ExerciseLevelUnavailableReason | null;
}

export const performanceService = {
  getLastPerformance: (exerciseId: string) =>
    apiClient.get<LastPerformance | null>(`/performance/exercises/${exerciseId}/last`),
  getRecords: (exerciseId: string) => apiClient.get<PersonalRecords>(`/performance/exercises/${exerciseId}/records`),
  getProgression: (exerciseId: string, metric: ProgressionMetric, period: ProgressionPeriod) =>
    apiClient.get<ProgressionPoint[]>(`/performance/exercises/${exerciseId}/progression?metric=${metric}&period=${period}`),
  getTopRecords: (limit = 5) => apiClient.get<TopRecord[]>(`/performance/records/top?limit=${limit}`),
  getExercisesWithData: () => apiClient.get<ExerciseWithData[]>("/performance/exercises"),
  getExerciseLevel: (exerciseId: string) => apiClient.get<ExerciseLevel>(`/performance/exercises/${exerciseId}/level`),
  getExerciseLevels: () => apiClient.get<ExerciseLevel[]>("/performance/exercises/levels"),
};
