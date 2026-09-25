import { apiClient } from "./apiClient";

export interface WorkoutExerciseInput {
  exerciseId: string;
  restSeconds?: number | null;
  targetSets?: number | null;
  targetReps?: number | null;
  targetLoadKg?: number | null;
  targetDurationSeconds?: number | null;
}

export interface WorkoutExercise extends WorkoutExerciseInput {
  exerciseCode: string;
  exerciseName: string;
  orderIndex: number;
}

export interface WorkoutSummary {
  id: string;
  name: string;
  description: string | null;
  estimatedDurationMinutes: number | null;
  exerciseCount: number;
  targetedMuscleNames: string[];
  updatedAt: string;
}

export interface WorkoutDetail {
  id: string;
  name: string;
  description: string | null;
  estimatedDurationMinutes: number | null;
  exercises: WorkoutExercise[];
  targetedMuscleCodes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrUpdateWorkoutInput {
  name: string;
  description?: string | null;
  estimatedDurationMinutes?: number | null;
  exercises: WorkoutExerciseInput[];
}

interface Page<T> {
  content: T[];
}

export const workoutService = {
  list: () => apiClient.get<Page<WorkoutSummary>>("/workouts"),
  getDetail: (id: string) => apiClient.get<WorkoutDetail>(`/workouts/${id}`),
  create: (input: CreateOrUpdateWorkoutInput) => apiClient.post<WorkoutDetail>("/workouts", input),
  update: (id: string, input: CreateOrUpdateWorkoutInput) => apiClient.put<WorkoutDetail>(`/workouts/${id}`, input),
  remove: (id: string) => apiClient.delete<void>(`/workouts/${id}`),
};
