/**
 * GYM-204: steps of the « Pour bien démarrer » checklist, in order. GYM-243: the same card is now
 * the « Défi de démarrage », with a « post » step; each step but the weight unlocks a starter
 * achievement (category STARTER on the back).
 */
export type StartStepKey = "session" | "follow" | "photo" | "goal" | "post" | "weight";

export const START_STEPS: StartStepKey[] = ["session", "follow", "photo", "goal", "post", "weight"];
export const FOLLOW_TARGET = 3;

/** GYM-243: the starter achievement each step unlocks. The weight step stays private and unlocks none. */
export const STARTER_ACHIEVEMENT_BY_STEP: Partial<Record<StartStepKey, string>> = {
  session: "STARTER_FIRST_SESSION",
  follow: "STARTER_FOLLOW_3",
  photo: "STARTER_PROFILE_PHOTO",
  goal: "STARTER_WEEKLY_GOAL",
  post: "STARTER_FIRST_POST",
};

/** What the checklist reads; undefined: not loaded yet. */
export interface StartChecklistData {
  sessionsCount: number | undefined;
  following: number | undefined;
  avatarUrl: string | null | undefined;
  weeklyGoal: number | null | undefined;
  latestWeightKg: number | null | undefined;
  /** GYM-243: posts published by the user. */
  postsCount: number | undefined;
  /** GYM-240: steps the user chose to skip (« Je préfère pas »), counted as done. */
  skipped?: StartStepKey[];
}

export interface StartChecklist {
  /** Every source answered: before that the card is not shown (never a false 0/5). */
  loaded: boolean;
  done: Record<StartStepKey, boolean>;
  doneCount: number;
  allDone: boolean;
}

/** Progress of the checklist, computed from data the app already has. */
export function startChecklist(data: StartChecklistData): StartChecklist {
  const loaded =
    data.sessionsCount !== undefined &&
    data.following !== undefined &&
    data.avatarUrl !== undefined &&
    data.weeklyGoal !== undefined &&
    data.latestWeightKg !== undefined &&
    data.postsCount !== undefined;
  const done: Record<StartStepKey, boolean> = {
    session: (data.sessionsCount ?? 0) > 0,
    follow: (data.following ?? 0) >= FOLLOW_TARGET,
    photo: !!data.avatarUrl,
    goal: data.weeklyGoal !== null && data.weeklyGoal !== undefined,
    post: (data.postsCount ?? 0) > 0,
    weight: data.latestWeightKg !== null && data.latestWeightKg !== undefined,
  };
  for (const key of data.skipped ?? []) done[key] = true;
  const doneCount = START_STEPS.filter((key) => done[key]).length;
  return { loaded, done, doneCount, allDone: doneCount === START_STEPS.length };
}
