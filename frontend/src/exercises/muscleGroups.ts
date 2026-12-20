import type { ExerciseSummary } from "@/services/exerciseService";
import { isNoEquipmentExercise } from "./noEquipment";

/**
 * GYM-206: the Exercises section browses the catalog by muscle group, one horizontal row each.
 * A group gathers catalog muscles (leaf codes, see the muscles table); an exercise belongs to every
 * group one of its PRIMARY muscles is in, so a bench press sits under Pectoraux only and a squat
 * under Jambes and Fessiers when both are primary.
 */
export interface MuscleGroup {
  key: MuscleGroupKey;
  muscles: readonly string[];
}

export type MuscleGroupKey = "CHEST" | "BACK" | "SHOULDERS" | "ARMS" | "LEGS" | "GLUTES" | "ABS" | "CARDIO";

export const MUSCLE_GROUPS: readonly MuscleGroup[] = [
  { key: "CHEST", muscles: ["CHEST"] },
  { key: "BACK", muscles: ["BACK", "LATS", "UPPER_BACK", "LOWER_BACK"] },
  { key: "SHOULDERS", muscles: ["SHOULDERS"] },
  { key: "ARMS", muscles: ["BICEPS", "TRICEPS", "FOREARMS"] },
  { key: "LEGS", muscles: ["QUADRICEPS", "HAMSTRINGS", "CALVES", "ADDUCTORS"] },
  { key: "GLUTES", muscles: ["GLUTES"] },
  { key: "ABS", muscles: ["ABS"] },
  { key: "CARDIO", muscles: ["CARDIO"] },
];

/** Exercises of a group, in the order given (the catalog's). */
export function exercisesInGroup(exercises: readonly ExerciseSummary[], group: MuscleGroup): ExerciseSummary[] {
  const muscles = new Set(group.muscles);
  return exercises.filter((exercise) => exercise.muscles.some((m) => m.role === "PRIMARY" && muscles.has(m.muscleCode)));
}

/** Non-empty groups with their exercises, in MUSCLE_GROUPS order. */
export function groupExercises(exercises: readonly ExerciseSummary[]): { group: MuscleGroup; exercises: ExerciseSummary[] }[] {
  return MUSCLE_GROUPS.map((group) => ({ group, exercises: exercisesInGroup(exercises, group) })).filter(
    (entry) => entry.exercises.length > 0,
  );
}

export type EquipmentKey = "barbell" | "dumbbell" | "cable" | "machine" | "kettlebell" | "band" | "medicineBall" | "roller" | "none";

/**
 * The catalog does not store the dataset's equipment field (see noEquipment.ts), but catalog codes
 * start with it ("OG_0428_DUMBBELL_STANDING_PREACHER_CURL"). Read from there; null when the code
 * says nothing (user-created exercises, "PUSH_UP"...), and then the card shows no equipment.
 */
const EQUIPMENT_BY_WORD: Record<string, EquipmentKey> = {
  BARBELL: "barbell",
  EZ: "barbell",
  DUMBBELL: "dumbbell",
  CABLE: "cable",
  LEVER: "machine",
  SMITH: "machine",
  SLED: "machine",
  ASSISTED: "machine",
  KETTLEBELL: "kettlebell",
  BAND: "band",
  RESISTANCE: "band",
  MEDICINE: "medicineBall",
  ROLLER: "roller",
  BODYWEIGHT: "none",
};

export function exerciseEquipment(exercise: Pick<ExerciseSummary, "code" | "systemExercise">): EquipmentKey | null {
  if (!exercise.systemExercise) return null;
  if (isNoEquipmentExercise(exercise)) return "none";
  const firstWord = exercise.code.replace(/^OG_\d+_/, "").split("_")[0];
  return EQUIPMENT_BY_WORD[firstWord] ?? null;
}
