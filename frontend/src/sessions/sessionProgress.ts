/**
 * Planned row count for one exercise of a session, same rule as SessionExerciseCard's minRows:
 * the workout's target sets if it declared any, otherwise the sets already done, otherwise 1.
 */
export function plannedSetCount(doneSets: number, targetSets: number): number {
  if (targetSets > 0) return targetSets;
  return doneSets > 0 ? doneSets : 1;
}

/**
 * Exercises counted as done in "X sur N exercices": every planned set validated (GYM-148).
 * An exercise with only some of its sets done is not counted yet, so the counter agrees with the
 * series-based percentage shown next to it. Without target sets, one validated set still counts.
 */
export function completedExerciseCount(exercises: { doneSets: number; targetSets: number }[]): number {
  return exercises.filter((e) => e.doneSets > 0 && e.doneSets >= plannedSetCount(e.doneSets, e.targetSets)).length;
}
