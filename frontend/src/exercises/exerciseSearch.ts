import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { MuscleSelectionState } from "@/components/BodyMap";
import { ExerciseSummary, exerciseService } from "@/services/exerciseService";
import { Muscle } from "@/services/muscleService";
import { NO_EQUIPMENT_EXERCISE_CODES } from "./noEquipment";
import { appLocale } from "@/i18n";
import { exerciseDisplayName, exerciseNamesForLanguage, muscleDisplayName } from "@/i18n/catalogNames";

// Exercise search shared by the Exercises tab and the workout form: by exercise name, by muscle
// group (typed muscle name or body map selection), or both at once.

/** Normalizes for accent/case-insensitive substring matching ("pectoraux" ~ "Pectoraux"). */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // GYM-188: Turkish dotless i has no decomposition; typed without a Turkish keyboard it is an "i".
    .replace(/ı/g, "i")
    .trim();
}

/** GYM-188: a name matches in the app's language and in French (the backend name). */
function nameMatches(names: string[], needle: string): boolean {
  return names.some((name) => normalizeSearchText(name).includes(needle));
}

/**
 * Resolves typed text against real muscle names (leaves and top-level groups alike): a top-level
 * group ("Haut du corps") expands to its children, so the by-muscles tier search can be reused
 * instead of a separate index.
 */
export function resolveMuscleCodes(muscles: Muscle[], text: string): string[] {
  const needle = normalizeSearchText(text);
  if (!needle) return [];
  const codes = new Set<string>();
  for (const muscle of muscles) {
    if (!nameMatches([muscleDisplayName(muscle.code, muscle.name), muscle.name], needle)) continue;
    if (muscle.parentCode === null) {
      muscles.filter((m) => m.parentCode === muscle.code).forEach((child) => codes.add(child.code));
    } else {
      codes.add(muscle.code);
    }
  }
  return Array.from(codes);
}

export function exerciseNameMatches(exercise: ExerciseSummary, text: string): boolean {
  const needle = normalizeSearchText(text);
  return needle === "" || nameMatches([exerciseDisplayName(exercise.code, exercise.name), exercise.name], needle);
}

/**
 * GYM-188: catalog codes whose name in the app's language contains the text. The backend only
 * searches the French names, so the translated ones are searched here and fetched by code.
 * Empty in French.
 */
export function exerciseCodesMatchingTranslatedName(text: string, language: string = appLocale(), limit = 40): string[] {
  const needle = normalizeSearchText(text);
  if (!needle) return [];
  const codes: string[] = [];
  for (const [code, name] of Object.entries(exerciseNamesForLanguage(language))) {
    if (!normalizeSearchText(name).includes(needle)) continue;
    codes.push(code);
    if (codes.length >= limit) break;
  }
  return codes;
}

export interface ExerciseSearchResult {
  exercise: ExerciseSummary;
  /** Match quality from the by-muscles search (1 = exact); null for a plain name match. */
  matchTier: number | null;
}

/** How many name matches the plain name search asks for (the catalog has 1300+ exercises). */
const NAME_SEARCH_SIZE = 40;

/**
 * Search rules:
 * - muscles selected on the body map: exercises for those primary/secondary muscles (tiers), and
 *   if a text is typed too, only the ones whose name contains it (muscle group + name);
 * - text only: exercises whose name contains it, then exercises for any muscle whose name
 *   contains it ("pec" finds both "Pec deck" and the chest exercises);
 * - nothing: no results (the caller shows a hint).
 * - "Sans matériel" (GYM-157): the same rules, but only among the no-equipment exercises; with
 *   nothing typed or selected it lists all of them.
 */
export function useExerciseSearch({
  text,
  selection,
  muscles,
  noEquipment = false,
}: {
  text: string;
  selection: Record<string, MuscleSelectionState>;
  muscles: Muscle[];
  noEquipment?: boolean;
}) {
  const trimmed = text.trim();
  const mainCodes = useMemo(
    () => Object.entries(selection).filter(([, s]) => s === "main").map(([code]) => code).sort(),
    [selection],
  );
  const subCodes = useMemo(
    () => Object.entries(selection).filter(([, s]) => s === "sub").map(([code]) => code).sort(),
    [selection],
  );
  const hasSelection = mainCodes.length > 0 || subCodes.length > 0;
  // GYM-188: muscle and exercise names depend on the app's language.
  const language = appLocale();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const typedMuscleCodes = useMemo(() => resolveMuscleCodes(muscles, trimmed), [muscles, trimmed, language]);

  const noEquipmentQuery = useNoEquipmentExercises(noEquipment);
  const translatedCodes = useMemo(
    () => exerciseCodesMatchingTranslatedName(trimmed, language, NAME_SEARCH_SIZE),
    [trimmed, language],
  );

  const bySelectionQuery = useQuery({
    queryKey: ["exercises-by-muscles", mainCodes, subCodes],
    queryFn: () => exerciseService.searchByMuscles(mainCodes, subCodes),
    enabled: hasSelection && !noEquipment,
  });

  const byNameQuery = useQuery({
    queryKey: ["exercises-search-name", trimmed],
    queryFn: () => exerciseService.search({ q: trimmed }, 0, NAME_SEARCH_SIZE),
    enabled: !noEquipment && !hasSelection && trimmed.length > 0,
  });

  const byTranslatedNameQuery = useQuery({
    queryKey: ["exercises-by-codes", translatedCodes],
    queryFn: () => exerciseService.getByCodes(translatedCodes),
    enabled: !noEquipment && !hasSelection && translatedCodes.length > 0,
  });

  const byTypedMuscleQuery = useQuery({
    queryKey: ["exercises-by-muscles", typedMuscleCodes, []],
    queryFn: () => exerciseService.searchByMuscles(typedMuscleCodes, []),
    enabled: !noEquipment && !hasSelection && typedMuscleCodes.length > 0,
  });

  const results = useMemo<ExerciseSearchResult[]>(() => {
    if (noEquipment) {
      return filterNoEquipmentResults(noEquipmentQuery.data ?? [], {
        text: trimmed,
        selectedCodes: [...mainCodes, ...subCodes],
        typedMuscleCodes,
      });
    }
    if (hasSelection) {
      return (bySelectionQuery.data ?? [])
        .filter((r) => exerciseNameMatches(r.exercise, trimmed))
        .map((r) => ({ exercise: r.exercise, matchTier: r.matchTier }));
    }
    if (trimmed === "") return [];
    const merged: ExerciseSearchResult[] = [];
    const seen = new Set<string>();
    for (const exercise of [...(byTranslatedNameQuery.data ?? []), ...(byNameQuery.data?.content ?? [])]) {
      if (seen.has(exercise.id)) continue;
      seen.add(exercise.id);
      merged.push({ exercise, matchTier: null });
    }
    for (const r of byTypedMuscleQuery.data ?? []) {
      if (seen.has(r.exercise.id)) continue;
      seen.add(r.exercise.id);
      merged.push({ exercise: r.exercise, matchTier: r.matchTier });
    }
    return merged;
  }, [
    noEquipment,
    noEquipmentQuery.data,
    mainCodes,
    subCodes,
    typedMuscleCodes,
    hasSelection,
    bySelectionQuery.data,
    byNameQuery.data,
    byTranslatedNameQuery.data,
    byTypedMuscleQuery.data,
    trimmed,
  ]);

  const isLoading = noEquipment
    ? noEquipmentQuery.isLoading
    : hasSelection
      ? bySelectionQuery.isLoading
      : (trimmed.length > 0 && byNameQuery.isLoading) ||
        (translatedCodes.length > 0 && byTranslatedNameQuery.isLoading) ||
        (typedMuscleCodes.length > 0 && byTypedMuscleQuery.isLoading);

  return { results, isLoading, hasQuery: noEquipment || hasSelection || trimmed.length > 0, hasSelection };
}

/** The no-equipment exercises (GYM-157), fetched once and kept: the list is fixed in the app. */
export function useNoEquipmentExercises(enabled: boolean) {
  return useQuery({
    queryKey: ["exercises-no-equipment"],
    queryFn: () => exerciseService.getByCodes([...NO_EQUIPMENT_EXERCISE_CODES]),
    enabled,
    staleTime: 60 * 60 * 1000,
  });
}

/**
 * Name / muscle search inside the no-equipment list: an exercise stays if it works one of the
 * selected muscles (body map), and if its name, or one of its muscles, matches the typed text.
 */
export function filterNoEquipmentResults(
  exercises: ExerciseSummary[],
  { text, selectedCodes, typedMuscleCodes }: { text: string; selectedCodes: string[]; typedMuscleCodes: string[] },
): ExerciseSearchResult[] {
  const works = (exercise: ExerciseSummary, codes: string[]) => exercise.muscles.some((m) => codes.includes(m.muscleCode));
  return exercises
    .filter((exercise) => selectedCodes.length === 0 || works(exercise, selectedCodes))
    .filter((exercise) => text === "" || exerciseNameMatches(exercise, text) || works(exercise, typedMuscleCodes))
    .map((exercise) => ({ exercise, matchTier: null }));
}
