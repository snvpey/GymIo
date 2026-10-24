import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { MuscleSelectionState } from "@/components/BodyMap";
import { ExerciseSummary, exerciseService } from "@/services/exerciseService";
import { Muscle } from "@/services/muscleService";

// Exercise search shared by the Exercises tab and the workout form: by exercise name, by muscle
// group (typed muscle name or body map selection), or both at once.

/** Normalizes for accent/case-insensitive substring matching ("pectoraux" ~ "Pectoraux"). */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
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
    if (!normalizeSearchText(muscle.name).includes(needle)) continue;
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
  return needle === "" || normalizeSearchText(exercise.name).includes(needle);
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
 */
export function useExerciseSearch({
  text,
  selection,
  muscles,
}: {
  text: string;
  selection: Record<string, MuscleSelectionState>;
  muscles: Muscle[];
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
  const typedMuscleCodes = useMemo(() => resolveMuscleCodes(muscles, trimmed), [muscles, trimmed]);

  const bySelectionQuery = useQuery({
    queryKey: ["exercises-by-muscles", mainCodes, subCodes],
    queryFn: () => exerciseService.searchByMuscles(mainCodes, subCodes),
    enabled: hasSelection,
  });

  const byNameQuery = useQuery({
    queryKey: ["exercises-search-name", trimmed],
    queryFn: () => exerciseService.search({ q: trimmed }, 0, NAME_SEARCH_SIZE),
    enabled: !hasSelection && trimmed.length > 0,
  });

  const byTypedMuscleQuery = useQuery({
    queryKey: ["exercises-by-muscles", typedMuscleCodes, []],
    queryFn: () => exerciseService.searchByMuscles(typedMuscleCodes, []),
    enabled: !hasSelection && typedMuscleCodes.length > 0,
  });

  const results = useMemo<ExerciseSearchResult[]>(() => {
    if (hasSelection) {
      return (bySelectionQuery.data ?? [])
        .filter((r) => exerciseNameMatches(r.exercise, trimmed))
        .map((r) => ({ exercise: r.exercise, matchTier: r.matchTier }));
    }
    if (trimmed === "") return [];
    const merged: ExerciseSearchResult[] = [];
    const seen = new Set<string>();
    for (const exercise of byNameQuery.data?.content ?? []) {
      seen.add(exercise.id);
      merged.push({ exercise, matchTier: null });
    }
    for (const r of byTypedMuscleQuery.data ?? []) {
      if (seen.has(r.exercise.id)) continue;
      seen.add(r.exercise.id);
      merged.push({ exercise: r.exercise, matchTier: r.matchTier });
    }
    return merged;
  }, [hasSelection, bySelectionQuery.data, byNameQuery.data, byTypedMuscleQuery.data, trimmed]);

  const isLoading = hasSelection
    ? bySelectionQuery.isLoading
    : (trimmed.length > 0 && byNameQuery.isLoading) || (typedMuscleCodes.length > 0 && byTypedMuscleQuery.isLoading);

  return { results, isLoading, hasQuery: hasSelection || trimmed.length > 0, hasSelection };
}
