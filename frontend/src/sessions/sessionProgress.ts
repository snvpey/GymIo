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

/**
 * GYM-237: external-load volume of a session, sum of reps x load over the sets that have both.
 * Null when no set carries an external load (body weight only, durations): never shown as 0.
 */
export function externalVolumeKg(exercises: { sets: { repetitions: number | null; externalLoadKg: number | null }[] }[]): number | null {
  let total = 0;
  let counted = false;
  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      if (set.repetitions != null && set.repetitions > 0 && set.externalLoadKg != null && set.externalLoadKg > 0) {
        total += set.repetitions * set.externalLoadKg;
        counted = true;
      }
    }
  }
  return counted ? total : null;
}

/**
 * GYM-237: whether a session beat the exercise's record, from its estimated 1RM progression (one
 * point per session). Same rule as the feed's « Nouveau record » (FeedService): the session's best
 * must be above every earlier session's, and there must be an earlier one (a first time is no record).
 */
export function isRecordSession(points: { sessionStartedAt: string; value: number }[], sessionStartedAt: string): boolean {
  const startedAt = Date.parse(sessionStartedAt);
  const current = points.find((point) => Date.parse(point.sessionStartedAt) === startedAt);
  if (!current) return false;
  const earlier = points.filter((point) => Date.parse(point.sessionStartedAt) < startedAt).map((point) => point.value);
  return earlier.length > 0 && current.value > Math.max(...earlier);
}
