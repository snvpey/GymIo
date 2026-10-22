import { apiClient } from "./apiClient";

export type VarietyPreference = "LOW" | "HIGH";

export interface WorkoutBuilderInput {
  targetMuscleCodes: string[];
  sessionsPerWeek: number;
  averageSessionDurationMinutes: number;
  varietyPreference: VarietyPreference;
  level?: string | null;
  objectives?: string[];
  constraints?: string[];
  // KAN-75 "régénérer": 0 or absent = base proposal, each increment proposes other exercises.
  variationSeed?: number;
}

export interface ProposedExercise {
  exerciseId: string;
  code: string;
  name: string;
  movementType: string | null;
  score: number;
}

export interface ProposedSession {
  sessionIndex: number;
  exercises: ProposedExercise[];
}

export interface WorkoutBuilderResult {
  sessions: ProposedSession[];
  warnings: string[];
  // KAN-75 "modifier": Rules-Engine-validated candidates, in ranking order, to swap in.
  alternatives: ProposedExercise[];
}

export const recommendationService = {
  generateWorkoutBuilder: (input: WorkoutBuilderInput) =>
    apiClient.post<WorkoutBuilderResult>("/recommendations/workout-builder", input),
};
