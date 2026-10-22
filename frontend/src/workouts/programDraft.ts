import { ProposedExercise, WorkoutBuilderResult } from "@/services/recommendationService";
import { CreateProgramInput } from "@/services/programService";

// KAN-75: editable copy of a Workout Builder proposal ("modifier" before "sauvegarder").
// Pure functions only, every edit returns a new draft so React state updates stay simple.

export interface ProgramDraftDay {
  exercises: ProposedExercise[];
}

export interface ProgramDraft {
  days: ProgramDraftDay[];
}

export function draftFromResult(result: WorkoutBuilderResult): ProgramDraft {
  return {
    days: result.sessions
      .slice()
      .sort((a, b) => a.sessionIndex - b.sessionIndex)
      .map((session) => ({ exercises: session.exercises.slice() })),
  };
}

function updateDay(draft: ProgramDraft, dayIndex: number, update: (exercises: ProposedExercise[]) => ProposedExercise[]) {
  return {
    days: draft.days.map((day, index) => (index === dayIndex ? { exercises: update(day.exercises.slice()) } : day)),
  };
}

export function removeExercise(draft: ProgramDraft, dayIndex: number, exerciseIndex: number): ProgramDraft {
  return updateDay(draft, dayIndex, (exercises) => exercises.filter((_, index) => index !== exerciseIndex));
}

export function moveExercise(draft: ProgramDraft, dayIndex: number, exerciseIndex: number, direction: -1 | 1): ProgramDraft {
  return updateDay(draft, dayIndex, (exercises) => {
    const target = exerciseIndex + direction;
    if (target < 0 || target >= exercises.length) {
      return exercises;
    }
    [exercises[exerciseIndex], exercises[target]] = [exercises[target], exercises[exerciseIndex]];
    return exercises;
  });
}

export function replaceExercise(
  draft: ProgramDraft,
  dayIndex: number,
  exerciseIndex: number,
  replacement: ProposedExercise,
): ProgramDraft {
  return updateDay(draft, dayIndex, (exercises) =>
    exercises.map((exercise, index) => (index === exerciseIndex ? replacement : exercise)),
  );
}

export function addExercise(draft: ProgramDraft, dayIndex: number, exercise: ProposedExercise): ProgramDraft {
  return updateDay(draft, dayIndex, (exercises) =>
    exercises.some((e) => e.exerciseId === exercise.exerciseId) ? exercises : [...exercises, exercise],
  );
}

export function removeDay(draft: ProgramDraft, dayIndex: number): ProgramDraft {
  return { days: draft.days.filter((_, index) => index !== dayIndex) };
}

/** Candidates that can still be added to (or swapped into) a day: not already in it. */
export function alternativesForDay(draft: ProgramDraft, dayIndex: number, alternatives: ProposedExercise[]) {
  const used = new Set(draft.days[dayIndex]?.exercises.map((e) => e.exerciseId) ?? []);
  return alternatives.filter((candidate) => !used.has(candidate.exerciseId));
}

/** Empty days are dropped: a saved day must contain at least one exercise (backend rule). */
export function savableDays(draft: ProgramDraft): ProgramDraftDay[] {
  return draft.days.filter((day) => day.exercises.length > 0);
}

export function toCreateProgramInput(
  draft: ProgramDraft,
  name: string,
  estimatedDurationMinutes: number | null,
): CreateProgramInput {
  return {
    name: name.trim(),
    estimatedDurationMinutes,
    days: savableDays(draft).map((day) => ({
      exercises: day.exercises.map((exercise) => ({ exerciseId: exercise.exerciseId })),
    })),
  };
}
