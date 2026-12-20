/** Session goals of the user (GYM-212), each optional: null means no goal. */
export interface SessionGoals {
  sessionsPerWeek: number | null;
  sessionsPerMonth: number | null;
  sessionsPerYear: number | null;
}

export type GoalKey = keyof SessionGoals;

export const NO_GOALS: SessionGoals = { sessionsPerWeek: null, sessionsPerMonth: null, sessionsPerYear: null };

/** Same bounds as the API. `start` is the value a first tap on + gives, `step` the size of a tap. */
export const GOAL_RULES: Record<GoalKey, { min: number; max: number; start: number; step: number }> = {
  sessionsPerWeek: { min: 1, max: 14, start: 3, step: 1 },
  sessionsPerMonth: { min: 1, max: 62, start: 12, step: 1 },
  sessionsPerYear: { min: 1, max: 400, start: 150, step: 10 },
};

export const GOAL_KEYS: GoalKey[] = ["sessionsPerWeek", "sessionsPerMonth", "sessionsPerYear"];

/** One tap on + (delta 1) or - (delta -1). Going below the minimum removes the goal. */
export function stepGoal(key: GoalKey, value: number | null, delta: 1 | -1): number | null {
  const rule = GOAL_RULES[key];
  if (value === null) return delta > 0 ? rule.start : null;
  const next = value + delta * rule.step;
  if (next < rule.min) return null;
  return Math.min(next, rule.max);
}

export function hasAnyGoal(goals: SessionGoals): boolean {
  return GOAL_KEYS.some((key) => goals[key] !== null);
}
