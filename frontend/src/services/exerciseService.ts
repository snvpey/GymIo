import { apiClient } from "./apiClient";
import { resolveOptionalMediaUrl } from "./mediaService";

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

/** Same as MAX_CODES_PER_LOOKUP in the backend's ExerciseService. */
const BY_CODES_CHUNK = 50;

interface Page<T> {
  content: T[];
  number: number; // current page index (0-based)
  last: boolean;
}

export interface MuscleSearchResult {
  exercise: ExerciseSummary;
  matchTier: number;
}

export const EXERCISE_PAGE_SIZE = 10;

// User media URLs are relative signed paths (KAN-107) - make them absolute for <Image>/video.
function withResolvedMedia<T extends ExerciseSummary>(exercise: T): T {
  return {
    ...exercise,
    photoUrl: resolveOptionalMediaUrl(exercise.photoUrl),
    videoUrl: resolveOptionalMediaUrl(exercise.videoUrl),
  };
}

export const exerciseService = {
  // The catalog is ~1300+ exercises (see 017-opengym-exercise-import.yaml) - fetched 10 at a
  // time via infinite scroll (see ExercisesScreen) rather than all at once.
  search: (filters: ExerciseSearchFilters = {}, page = 0, size = EXERCISE_PAGE_SIZE) => {
    const params = new URLSearchParams();
    if (filters.muscle) params.set("muscle", filters.muscle);
    if (filters.measurementProfile) params.set("measurementProfile", filters.measurementProfile);
    if (filters.q) params.set("q", filters.q);
    params.set("page", String(page));
    params.set("size", String(size));

    return apiClient
      .get<Page<ExerciseSummary>>(`/exercises?${params.toString()}`)
      .then((page) => ({ ...page, content: page.content.map(withResolvedMedia) }));
  },
  getDetail: (id: string) => apiClient.get<ExerciseDetail>(`/exercises/${id}`).then(withResolvedMedia),
  // GYM-150: the ready-made workouts are lists of catalog codes. Order is kept, unknown codes skipped.
  // GYM-157: the backend reads at most 50 codes per call, so longer lists are sent in chunks.
  getByCodes: async (codes: string[]) => {
    const chunks: string[][] = [];
    for (let i = 0; i < codes.length; i += BY_CODES_CHUNK) chunks.push(codes.slice(i, i + BY_CODES_CHUNK));
    const pages = await Promise.all(
      chunks.map((chunk) => apiClient.get<ExerciseSummary[]>(`/exercises/by-codes?codes=${chunk.map(encodeURIComponent).join(",")}`)),
    );
    return pages.flat().map(withResolvedMedia);
  },
  create: (input: CreateExerciseInput) => apiClient.post<ExerciseDetail>("/exercises", input).then(withResolvedMedia),
  searchByMuscles: (main: string[], sub: string[]) => {
    const params = new URLSearchParams();
    if (main.length > 0) params.set("main", main.join(","));
    if (sub.length > 0) params.set("sub", sub.join(","));
    return apiClient
      .get<MuscleSearchResult[]>(`/exercises/by-muscles?${params.toString()}`)
      .then((results) => results.map((r) => ({ ...r, exercise: withResolvedMedia(r.exercise) })));
  },
};
