import { apiClient } from "./apiClient";
import { resolveOptionalMediaUrl } from "./mediaService";
import { addOwnExercise, findLocalByCodes, searchLocalByMuscles, searchLocalExercises } from "@/exercises/localCatalog";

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
  // GYM-198: the catalog (1300+ exercises) and the user's own exercises are on the phone (see
  // exercises/localCatalog.ts), so the list, the searches and the ready-made workouts answer at
  // once, offline or with the backend asleep. Same filters and order as GET /exercises.
  search: async (filters: ExerciseSearchFilters = {}, page = 0, size = EXERCISE_PAGE_SIZE): Promise<Page<ExerciseSummary>> =>
    searchLocalExercises(filters, page, size),
  getDetail: (id: string) => apiClient.get<ExerciseDetail>(`/exercises/${id}`).then(withResolvedMedia),
  // GYM-150: the ready-made workouts are lists of catalog codes. Order is kept, unknown codes skipped.
  // GYM-157: the backend reads at most 50 codes per call, so longer lists are sent in chunks.
  // GYM-198: read on the phone; only codes the phone does not know yet (an exercise added to the
  // catalog after the last sync) are asked to the backend, and skipped if it cannot answer.
  getByCodes: async (codes: string[]) => {
    const { found, missing } = findLocalByCodes(codes);
    if (missing.length === 0) return found;
    const chunks: string[][] = [];
    for (let i = 0; i < missing.length; i += BY_CODES_CHUNK) chunks.push(missing.slice(i, i + BY_CODES_CHUNK));
    const fetched = await Promise.all(
      chunks.map((chunk) =>
        apiClient
          .get<ExerciseSummary[]>(`/exercises/by-codes?codes=${chunk.map(encodeURIComponent).join(",")}`)
          .catch(() => [] as ExerciseSummary[]),
      ),
    );
    const byCode = new Map([...found, ...fetched.flat().map(withResolvedMedia)].map((e) => [e.code, e]));
    return codes.map((code) => byCode.get(code.trim())).filter((e): e is ExerciseSummary => e !== undefined);
  },
  create: (input: CreateExerciseInput) =>
    apiClient
      .post<ExerciseDetail>("/exercises", input)
      .then(withResolvedMedia)
      .then((exercise) => {
        addOwnExercise(exercise);
        return exercise;
      }),
  // GYM-198: same tiers as GET /exercises/by-muscles (MuscleMatchRanking), computed on the phone.
  searchByMuscles: async (main: string[], sub: string[]): Promise<MuscleSearchResult[]> => searchLocalByMuscles(main, sub),
};
