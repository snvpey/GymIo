import AsyncStorage from "@react-native-async-storage/async-storage";
import type { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { apiClient } from "@/services/apiClient";
import { resolveOptionalMediaUrl } from "@/services/mediaService";
import type { ExerciseSearchFilters, ExerciseSummary, MuscleSearchResult } from "@/services/exerciseService";
import type { Muscle } from "@/services/muscleService";

/**
 * GYM-198. The exercise catalog lives on the phone, like Fitbod or MuscleWiki: the app ships a copy
 * (data/exerciseCatalog.json, written by tools/exercise-catalog/export_catalog.py), so the
 * Exercises tab, the searches and the ready-made workouts work at once on a first connection,
 * with the backend asleep or no network at all. In the background the app asks the backend
 * whether the catalog changed (version) and fetches the user's own exercises, then keeps both on
 * the phone. Photos and videos stay on the server (device image cache).
 */

interface BundledCatalog {
  version: string;
  exercises: ExerciseSummary[];
  muscles: Muscle[];
}

// require, not import: TypeScript would otherwise infer a type from 800 kB of JSON.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const BUNDLED = require("@/data/exerciseCatalog.json") as BundledCatalog;

/** Muscles as shipped, shown until /muscles answers (see App.tsx). */
export const BUNDLED_MUSCLES: Muscle[] = BUNDLED.muscles;

const CATALOG_STORAGE_KEY = "gymio.exerciseCatalog.v1";
const OWN_STORAGE_KEY = "gymio.ownExercises.v1";

interface CatalogResponse {
  version: string;
  /** null when the version sent is already the current one. */
  exercises: ExerciseSummary[] | null;
}

interface LocalCatalogState {
  version: string;
  /** The catalog's system exercises, ordered by id like the backend. */
  catalog: ExerciseSummary[];
  /** Exercises created by the signed-in user, ordered by id. */
  own: ExerciseSummary[];
}

export const useLocalCatalog = create<LocalCatalogState>(() => ({
  version: BUNDLED.version,
  catalog: BUNDLED.exercises,
  own: [],
}));

function withResolvedMedia(exercise: ExerciseSummary): ExerciseSummary {
  return {
    ...exercise,
    photoUrl: resolveOptionalMediaUrl(exercise.photoUrl),
    videoUrl: resolveOptionalMediaUrl(exercise.videoUrl),
  };
}

const byId = (a: ExerciseSummary, b: ExerciseSummary) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

let hydration: Promise<void> | null = null;
// Set when saved copies replaced the shipped ones: lists computed before must be recomputed.
let restoredFromStorage = false;

/** Loads the copies saved by an earlier sync. Called once at app start; safe to call again. */
export function hydrateLocalCatalog(): Promise<void> {
  if (!hydration) {
    hydration = (async () => {
      const [saved, own] = await Promise.all([
        readJson<{ version: string; exercises: ExerciseSummary[] }>(CATALOG_STORAGE_KEY),
        readJson<ExerciseSummary[]>(OWN_STORAGE_KEY),
      ]);
      const update: Partial<LocalCatalogState> = {};
      if (saved && saved.version && Array.isArray(saved.exercises) && saved.exercises.length > 0) {
        update.version = saved.version;
        update.catalog = saved.exercises;
      }
      if (Array.isArray(own) && own.length > 0) update.own = own;
      restoredFromStorage = Object.keys(update).length > 0;
      useLocalCatalog.setState(update);
    })();
  }
  return hydration;
}

/** Every query computed from the local catalog ("exercises-all", "exercises-by-muscles"...). */
export function invalidateExerciseQueries(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) => typeof query.queryKey[0] === "string" && query.queryKey[0].startsWith("exercises"),
  });
}

/**
 * Background refresh after sign-in: the catalog when its version changed, the user's own
 * exercises every time. Failures keep the local copies (asleep or offline backend).
 */
export async function syncExerciseCatalog(queryClient: QueryClient): Promise<void> {
  await hydrateLocalCatalog();
  const { version } = useLocalCatalog.getState();
  const [catalogResult, ownResult] = await Promise.allSettled([
    apiClient.get<CatalogResponse>(`/exercises/catalog?version=${encodeURIComponent(version)}`),
    apiClient.get<ExerciseSummary[]>("/exercises/mine"),
  ]);

  let changed = restoredFromStorage;
  restoredFromStorage = false;
  if (catalogResult.status === "fulfilled" && catalogResult.value.exercises && catalogResult.value.exercises.length > 0) {
    const exercises = catalogResult.value.exercises.map(withResolvedMedia).sort(byId);
    useLocalCatalog.setState({ version: catalogResult.value.version, catalog: exercises });
    writeJson(CATALOG_STORAGE_KEY, { version: catalogResult.value.version, exercises });
    changed = true;
  }
  if (ownResult.status === "fulfilled") {
    const own = ownResult.value.map(withResolvedMedia).sort(byId);
    if (JSON.stringify(own) !== JSON.stringify(useLocalCatalog.getState().own)) {
      useLocalCatalog.setState({ own });
      writeJson(OWN_STORAGE_KEY, own);
      changed = true;
    }
  }
  if (changed) await invalidateExerciseQueries(queryClient);
}

/** A just-created exercise, shown right away without waiting for the next sync. */
export function addOwnExercise(exercise: ExerciseSummary): void {
  const own = [...useLocalCatalog.getState().own.filter((e) => e.id !== exercise.id), exercise].sort(byId);
  useLocalCatalog.setState({ own });
  writeJson(OWN_STORAGE_KEY, own);
}

/** Sign-out: the next account must not see this one's exercises. The shipped catalog stays. */
export function clearOwnExercises(): void {
  useLocalCatalog.setState({ own: [] });
  AsyncStorage.removeItem(OWN_STORAGE_KEY).catch(() => {});
}

// ---------------------------------------------------------------------------------------------
// Searches, same rules as the backend's ExerciseService.

function visibleExercises(): ExerciseSummary[] {
  const { own, catalog } = useLocalCatalog.getState();
  // User-created exercises lead, like the backend's "systemExercise asc, id asc" order.
  return own.length > 0 ? [...own, ...catalog] : catalog;
}

/** Lower case without accents, for the name filter. */
function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export interface LocalPage {
  content: ExerciseSummary[];
  number: number;
  last: boolean;
}

/** GET /exercises: optional muscle, measurement profile and French name filters, paged. */
export function searchLocalExercises(filters: ExerciseSearchFilters, page: number, size: number): LocalPage {
  const needle = filters.q ? fold(filters.q.trim()) : "";
  const matches = visibleExercises().filter(
    (exercise) =>
      (!filters.muscle || exercise.muscles.some((m) => m.muscleCode === filters.muscle)) &&
      (!filters.measurementProfile || exercise.measurementProfiles.includes(filters.measurementProfile)) &&
      (needle === "" || fold(exercise.name ?? "").includes(needle)),
  );
  const start = page * size;
  return { content: matches.slice(start, start + size), number: page, last: start + size >= matches.length };
}

/** GET /exercises/by-codes: in the order asked, unknown codes reported apart. */
export function findLocalByCodes(codes: string[]): { found: ExerciseSummary[]; missing: string[] } {
  const byCode = new Map<string, ExerciseSummary>();
  for (const exercise of visibleExercises()) if (!byCode.has(exercise.code)) byCode.set(exercise.code, exercise);
  const found: ExerciseSummary[] = [];
  const missing: string[] = [];
  for (const code of Array.from(new Set(codes.map((c) => c.trim()).filter(Boolean)))) {
    const exercise = byCode.get(code);
    if (exercise) found.push(exercise);
    else missing.push(code);
  }
  return { found, missing };
}

const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((v) => b.has(v));
const containsAll = (set: Set<string>, values: Set<string>) => [...values].every((v) => set.has(v));

/** Port of the backend's MuscleMatchRanking: 1 (exact) to 5 (sub only), 0 when it does not match. */
export function muscleMatchTier(
  exercisePrimary: Set<string>,
  exerciseSecondary: Set<string>,
  selectedMain: Set<string>,
  selectedSub: Set<string>,
): number {
  if (sameSet(exercisePrimary, selectedMain) && sameSet(exerciseSecondary, selectedSub)) return 1;
  if (sameSet(exercisePrimary, selectedMain)) return 2;
  const exerciseAll = new Set([...exercisePrimary, ...exerciseSecondary]);
  const selectedAll = new Set([...selectedMain, ...selectedSub]);
  if (sameSet(exerciseAll, selectedAll)) return 3;
  if (selectedMain.size > 0 && containsAll(exercisePrimary, selectedMain)) return 4;
  if (selectedSub.size > 0 && containsAll(exerciseAll, selectedSub)) return 5;
  return 0;
}

/** GET /exercises/by-muscles: tier, then user-created first, then name. */
export function searchLocalByMuscles(mainCodes: string[], subCodes: string[]): MuscleSearchResult[] {
  const main = new Set(mainCodes);
  const sub = new Set(subCodes);
  const selected = new Set([...main, ...sub]);
  if (selected.size === 0) return [];
  const results: MuscleSearchResult[] = [];
  for (const exercise of visibleExercises()) {
    if (!exercise.muscles.some((m) => selected.has(m.muscleCode))) continue;
    const primary = new Set(exercise.muscles.filter((m) => m.role === "PRIMARY").map((m) => m.muscleCode));
    const secondary = new Set(exercise.muscles.filter((m) => m.role === "SECONDARY").map((m) => m.muscleCode));
    const tier = muscleMatchTier(primary, secondary, main, sub);
    if (tier > 0) results.push({ exercise, matchTier: tier });
  }
  const sortName = (e: ExerciseSummary) => e.name ?? e.code;
  return results.sort(
    (a, b) =>
      a.matchTier - b.matchTier ||
      Number(a.exercise.systemExercise) - Number(b.exercise.systemExercise) ||
      (sortName(a.exercise) < sortName(b.exercise) ? -1 : sortName(a.exercise) > sortName(b.exercise) ? 1 : 0),
  );
}
