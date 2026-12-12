import type { WorkoutExerciseInput } from "@/services/workoutService";
import i18n from "@/i18n";
import { formatDecimal } from "@/utils/format";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/**
 * "3 × 10 · 40 kg", from whatever targets the exercise has. GYM-150: the rest time is no longer
 * shown anywhere (the value is still stored on old workouts, just not displayed or asked for).
 */
export function exerciseTargetSummary(
  exercise: Pick<WorkoutExerciseInput, "targetSets" | "targetReps" | "targetDurationSeconds" | "targetLoadKg">,
  t: Translate,
): string {
  const parts: string[] = [];
  const sets = exercise.targetSets;
  if (exercise.targetDurationSeconds) {
    parts.push(sets ? `${sets} × ${exercise.targetDurationSeconds} ${i18n.t("units.second")}` : `${exercise.targetDurationSeconds} ${i18n.t("units.second")}`);
  } else if (sets || exercise.targetReps) {
    parts.push(`${sets ?? "?"} × ${exercise.targetReps ?? "?"}`);
  }
  if (exercise.targetLoadKg) parts.push(`${formatDecimal(exercise.targetLoadKg)} ${i18n.t("units.kg")}`);
  return parts.length > 0 ? parts.join(" · ") : t("workouts.noTargets");
}

/** "6 exercices · 45 min" for a workout row. */
export function workoutMetaLine(exerciseCount: number, minutes: number | null | undefined, t: Translate): string {
  const parts = [t("workouts.metaExercises", { count: exerciseCount })];
  if (minutes != null) parts.push(t("workouts.metaMinutes", { count: minutes }));
  return parts.join(" · ");
}
