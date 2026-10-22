import { apiClient } from "./apiClient";
import { WorkoutDetail, WorkoutExerciseInput } from "./workoutService";

// KAN-75: multi-day program saved from the Workout Builder. Each day is a regular workout.

export interface ProgramDayInput {
  name?: string | null;
  exercises: WorkoutExerciseInput[];
}

export interface CreateProgramInput {
  name: string;
  estimatedDurationMinutes?: number | null;
  days: ProgramDayInput[];
}

export interface ProgramSummary {
  id: string;
  name: string;
  dayCount: number;
  createdAt: string;
}

export interface ProgramDay {
  dayIndex: number;
  workout: WorkoutDetail;
}

export interface ProgramDetail {
  id: string;
  name: string;
  days: ProgramDay[];
  createdAt: string;
}

export const programService = {
  list: () => apiClient.get<ProgramSummary[]>("/programs"),
  getDetail: (id: string) => apiClient.get<ProgramDetail>(`/programs/${id}`),
  create: (input: CreateProgramInput) => apiClient.post<ProgramDetail>("/programs", input),
  remove: (id: string) => apiClient.delete<void>(`/programs/${id}`),
};
