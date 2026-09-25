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
}

export const recommendationService = {
  generateWorkoutBuilder: (input: WorkoutBuilderInput) =>
    apiClient.post<WorkoutBuilderResult>("/recommendations/workout-builder", input),
};
