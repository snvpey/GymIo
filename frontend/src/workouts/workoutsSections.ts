import type { TFunction } from "i18next";

/** GYM-205: the three sections of the Workouts tab, in display order. */
export type WorkoutsSection = "mine" | "examples" | "exercises";

/** What another screen can ask the Workouts tab to open (GYM-149, GYM-205). */
export type WorkoutsIntent = "examples" | "create" | "builder" | "exercises";

/** Options of the segmented control on top of the Workouts tab. */
export function workoutsSectionOptions(t: TFunction, workoutCount: number | undefined): { value: WorkoutsSection; label: string }[] {
  return [
    {
      value: "mine",
      label: workoutCount !== undefined && workoutCount > 0 ? t("workouts.tabMineCount", { count: workoutCount }) : t("workouts.tabMine"),
    },
    { value: "examples", label: t("workouts.tabExamples") },
    { value: "exercises", label: t("workouts.tabExercises") },
  ];
}

/** The section an intent lands on, or null when the intent opens a full-screen mode instead. */
export function sectionForIntent(intent: WorkoutsIntent): WorkoutsSection | null {
  if (intent === "examples") return "examples";
  if (intent === "exercises") return "exercises";
  return null;
}
