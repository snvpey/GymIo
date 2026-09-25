import { apiClient } from "./apiClient";

export type MeasurementProfile = "BODYWEIGHT_REPS" | "WEIGHTED_REPS" | "TIME" | "WEIGHTED_TIME";
export type MuscleRole = "PRIMARY" | "SECONDARY";

export interface MuscleTarget {
  muscleCode: string;
  role: MuscleRole;
}

export interface ExerciseSummary {
  id: string;
  code: string;
  name: string;
  systemExercise: boolean;
  movementType: string | null;
  measurementProfiles: MeasurementProfile[];
  muscles: MuscleTarget[];
  // Third-party media (Gym visual, via hasaneyldrm/exercises-dataset) - null for exercises with
  // no equivalent media (hand-seeded ones, user-created ones). Whenever photoUrl/videoUrl is
  // rendered, mediaAttribution must be shown alongside it - that's a condition of the license
  // this media is redistributed under, not a cosmetic choice (see 018-exercise-media.yaml).
  photoUrl: string | null;
  videoUrl: string | null;
  mediaAttribution: string | null;
}

export interface ExerciseDetail extends ExerciseSummary {
  description: string | null;
  estimatedCaloriesPerMinute: number | null;
  instructions: string | null;
}

export interface CreateExerciseInput {
  name: string;
  description?: string | null;
  movementType?: string | null;
  instructions?: string | null;
  measurementProfiles: MeasurementProfile[];
  muscles: MuscleTarget[];
  // Uploaded via mediaService before this input is submitted - see CreateExerciseForm.
  photoUrl?: string | null;
  videoUrl?: string | null;
}

export interface ExerciseSearchFilters {
  muscle?: string | null;
  measurementProfile?: MeasurementProfile | null;
  q?: string | null;
}

interface Page<T> {
  content: T[];
}

export interface MuscleSearchResult {
  exercise: ExerciseSummary;
  matchTier: number;
}

export const exerciseService = {
  search: (filters: ExerciseSearchFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.muscle) params.set("muscle", filters.muscle);
    if (filters.measurementProfile) params.set("measurementProfile", filters.measurementProfile);
    if (filters.q) params.set("q", filters.q);
    // The catalog is ~1300+ exercises (see 017-opengym-exercise-import.yaml) - a small fixed page
    // size here (it used to be 50) silently truncated "Tous les exercices" to a fraction of the
    // real DB content, which looked like most of the catalog had vanished. This isn't a real
    // pagination UI yet (no infinite scroll), so request enough to cover the whole catalog in one
    // page rather than half-building pagination for a dataset this size.
    params.set("size", "2000");

    return apiClient.get<Page<ExerciseSummary>>(`/exercises?${params.toString()}`);
  },
  getDetail: (id: string) => apiClient.get<ExerciseDetail>(`/exercises/${id}`),
  create: (input: CreateExerciseInput) => apiClient.post<ExerciseDetail>("/exercises", input),
  searchByMuscles: (main: string[], sub: string[]) => {
    const params = new URLSearchParams();
    if (main.length > 0) params.set("main", main.join(","));
    if (sub.length > 0) params.set("sub", sub.join(","));
    return apiClient.get<MuscleSearchResult[]>(`/exercises/by-muscles?${params.toString()}`);
  },
};
