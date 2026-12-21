import type { ExerciseSummary } from "@/services/exerciseService";
import type { CreateOrUpdateWorkoutInput, WorkoutExerciseInput } from "@/services/workoutService";

/**
 * Ready-made workouts of the Workouts "Exemples" tab (GYM-150, Basic-Fit "Examples" list) and of
 * the first-launch state (GYM-149). Each one is a list of catalog codes (OG_ exercises that have a
 * video, see 018-exercise-media.yaml) with GymIo's usual default targets. Adding one resolves the
 * codes through /exercises/by-codes and creates a normal workout the user can then edit: there is
 * no separate "template" model, an example is only a starting point.
 *
 * No rest time here on purpose (GYM-150: "les temps de pause ça fait chier le monde").
 */

/** GYM-227: rows of the "Tout prêts" tab, in display order. */
export const EXAMPLE_THEMES = ["start", "gym", "core", "home"] as const;
export type ExampleTheme = (typeof EXAMPLE_THEMES)[number];

export interface WorkoutExampleExercise {
  code: string;
  sets: number;
  reps: number;
}

export interface WorkoutExample {
  key: string;
  /** i18n key of the name, under workouts.examples. */
  nameKey: string;
  /** i18n key of the one-line focus (muscles), under workouts.examples. */
  focusKey: string;
  estimatedDurationMinutes: number;
  /** Shown first to a brand-new user. */
  beginnerFriendly?: boolean;
  /** GYM-227: the row it appears in, under "Tout prêts". */
  theme: ExampleTheme;
  exercises: WorkoutExampleExercise[];
}

const x = (code: string, sets = 3, reps = 10): WorkoutExampleExercise => ({ code, sets, reps });

export const WORKOUT_EXAMPLES: WorkoutExample[] = [
  {
    key: "full-body-beginner",
    theme: "start",
    nameKey: "workouts.examples.fullBodyBeginner",
    focusKey: "workouts.examples.fullBodyBeginnerFocus",
    estimatedDurationMinutes: 40,
    beginnerFriendly: true,
    exercises: [
      x("OG_0413_DUMBBELL_SQUAT"),
      x("OG_0289_DUMBBELL_BENCH_PRESS"),
      x("OG_0293_DUMBBELL_BENT_OVER_ROW"),
      x("OG_0405_DUMBBELL_SEATED_SHOULDER_PRESS"),
      x("OG_0662_PUSH_UP", 3, 8),
      x("OG_0274_CRUNCH_FLOOR", 3, 15),
    ],
  },
  {
    key: "upper-body",
    theme: "start",
    nameKey: "workouts.examples.upperBody",
    focusKey: "workouts.examples.upperBodyFocus",
    estimatedDurationMinutes: 50,
    beginnerFriendly: true,
    exercises: [
      x("OG_0289_DUMBBELL_BENCH_PRESS"),
      x("OG_0198_CABLE_PULLDOWN"),
      x("OG_0405_DUMBBELL_SEATED_SHOULDER_PRESS"),
      x("OG_0180_CABLE_LOW_SEATED_ROW"),
      x("OG_0031_BARBELL_CURL", 3, 12),
      x("OG_0200_CABLE_PUSHDOWN_WITH_ROPE_ATTACHMENT", 3, 12),
    ],
  },
  {
    key: "lower-body",
    theme: "start",
    nameKey: "workouts.examples.lowerBody",
    focusKey: "workouts.examples.lowerBodyFocus",
    estimatedDurationMinutes: 45,
    beginnerFriendly: true,
    exercises: [
      x("OG_0739_SLED_45_LEG_PRESS"),
      x("OG_0336_DUMBBELL_LUNGE"),
      x("OG_0085_BARBELL_ROMANIAN_DEADLIFT"),
      x("OG_0585_LEVER_LEG_EXTENSION", 3, 12),
      x("OG_0599_LEVER_SEATED_LEG_CURL", 3, 12),
      x("OG_0594_LEVER_SEATED_CALF_RAISE", 3, 15),
    ],
  },
  {
    key: "push",
    theme: "gym",
    nameKey: "workouts.examples.push",
    focusKey: "workouts.examples.pushFocus",
    estimatedDurationMinutes: 50,
    exercises: [
      x("OG_0025_BARBELL_BENCH_PRESS", 4, 8),
      x("OG_0314_DUMBBELL_INCLINE_BENCH_PRESS"),
      x("OG_0091_BARBELL_SEATED_OVERHEAD_PRESS"),
      x("OG_0334_DUMBBELL_LATERAL_RAISE", 3, 12),
      x("OG_0308_DUMBBELL_FLY", 3, 12),
      x("OG_0241_CABLE_TRICEPS_PUSHDOWN_V_BAR", 3, 12),
    ],
  },
  {
    key: "pull",
    theme: "gym",
    nameKey: "workouts.examples.pull",
    focusKey: "workouts.examples.pullFocus",
    estimatedDurationMinutes: 50,
    exercises: [
      x("OG_0198_CABLE_PULLDOWN"),
      x("OG_0027_BARBELL_BENT_OVER_ROW", 4, 8),
      x("OG_0180_CABLE_LOW_SEATED_ROW"),
      x("OG_0380_DUMBBELL_REAR_LATERAL_RAISE", 3, 12),
      x("OG_0294_DUMBBELL_BICEPS_CURL", 3, 12),
      x("OG_0313_DUMBBELL_HAMMER_CURL", 3, 12),
    ],
  },
  {
    key: "legs",
    theme: "gym",
    nameKey: "workouts.examples.legs",
    focusKey: "workouts.examples.legsFocus",
    estimatedDurationMinutes: 55,
    exercises: [
      x("OG_0043_BARBELL_FULL_SQUAT", 4, 8),
      x("OG_0085_BARBELL_ROMANIAN_DEADLIFT"),
      x("OG_0739_SLED_45_LEG_PRESS"),
      x("OG_0586_LEVER_LYING_LEG_CURL", 3, 12),
      x("OG_0585_LEVER_LEG_EXTENSION", 3, 12),
      x("OG_0417_DUMBBELL_STANDING_CALF_RAISE", 3, 15),
    ],
  },
  {
    key: "abs",
    theme: "core",
    nameKey: "workouts.examples.abs",
    focusKey: "workouts.examples.absFocus",
    estimatedDurationMinutes: 20,
    exercises: [
      x("OG_0274_CRUNCH_FLOOR", 3, 15),
      x("OG_0175_CABLE_KNEELING_CRUNCH", 3, 12),
      x("OG_0474_HANGING_STRAIGHT_LEG_HIP_RAISE"),
      x("OG_0277_DECLINE_CRUNCH", 3, 12),
    ],
  },
  // GYM-157: "À la maison", only no-equipment exercises (see exercises/noEquipment.ts).
  {
    key: "home-full-body",
    theme: "home",
    nameKey: "workouts.examples.homeFullBody",
    focusKey: "workouts.examples.homeFullBodyFocus",
    estimatedDurationMinutes: 30,
    exercises: [
      x("OG_1685_SQUAT_TO_OVERHEAD_REACH", 3, 15),
      x("OG_0662_PUSH_UP", 3, 10),
      x("OG_3167_BODYWEIGHT_SQUATTING_ROW_WITH_TOWEL", 3, 12),
      x("OG_1460_WALKING_LUNGE", 3, 10),
      x("OG_3013_LOW_GLUTE_BRIDGE_ON_FLOOR", 3, 15),
      x("OG_1160_BURPEE", 3, 10),
    ],
  },
  {
    key: "home-upper-body",
    theme: "home",
    nameKey: "workouts.examples.homeUpperBody",
    focusKey: "workouts.examples.homeUpperBodyFocus",
    estimatedDurationMinutes: 30,
    exercises: [
      x("OG_0662_PUSH_UP", 3, 10),
      x("OG_3165_BODYWEIGHT_STANDING_ROW_WITH_TOWEL", 3, 12),
      x("OG_0699_SHOULDER_TAP_PUSH_UP", 3, 10),
      x("OG_1773_ONE_ARM_TOWEL_ROW", 3, 10),
      x("OG_0129_BENCH_DIP_KNEES_BENT", 3, 12),
      x("OG_1770_BICEPS_LEG_CONCENTRATION_CURL", 3, 12),
    ],
  },
  {
    key: "home-abs",
    theme: "core",
    nameKey: "workouts.examples.homeAbs",
    focusKey: "workouts.examples.homeAbsFocus",
    estimatedDurationMinutes: 20,
    exercises: [
      x("OG_0274_CRUNCH_FLOOR", 3, 15),
      x("OG_0872_REVERSE_CRUNCH", 3, 12),
      x("OG_0687_RUSSIAN_TWIST", 3, 20),
      x("OG_0630_MOUNTAIN_CLIMBER", 3, 20),
      x("OG_0464_FRONT_PLANK_WITH_TWIST", 3, 10),
      x("OG_0276_DEAD_BUG", 3, 12),
    ],
  },
];

/**
 * Workout input for an example, from the exercises the backend actually found (same order as the
 * example, unknown codes already dropped). Targets keep the example's sets and reps; a timed
 * exercise gets a duration target instead of reps, and nothing gets a rest time.
 */
export function buildWorkoutFromExample(
  example: WorkoutExample,
  name: string,
  resolved: Pick<ExerciseSummary, "id" | "code" | "measurementProfiles">[],
): CreateOrUpdateWorkoutInput {
  const byCode = new Map(resolved.map((exercise) => [exercise.code, exercise]));
  const exercises: WorkoutExerciseInput[] = [];
  for (const item of example.exercises) {
    const exercise = byCode.get(item.code);
    if (!exercise) continue;
    const profiles = exercise.measurementProfiles;
    const timed = profiles.length > 0 && profiles.every((p) => p === "TIME" || p === "WEIGHTED_TIME");
    exercises.push({
      exerciseId: exercise.id,
      targetSets: item.sets,
      targetReps: timed ? null : item.reps,
      targetDurationSeconds: timed ? 30 : null,
      targetLoadKg: null,
      restSeconds: null,
    });
  }
  return { name, description: null, estimatedDurationMinutes: example.estimatedDurationMinutes, exercises };
}

/** Examples to suggest first: the beginner-friendly ones lead, the rest keep their order. */
export function examplesInDisplayOrder(): WorkoutExample[] {
  return [...WORKOUT_EXAMPLES.filter((e) => e.beginnerFriendly), ...WORKOUT_EXAMPLES.filter((e) => !e.beginnerFriendly)];
}

/** GYM-227: the examples grouped by theme, in theme order; a theme without example is left out. */
export function examplesByTheme(
  examples: readonly WorkoutExample[] = WORKOUT_EXAMPLES,
): { theme: ExampleTheme; examples: WorkoutExample[] }[] {
  return EXAMPLE_THEMES.map((theme) => ({ theme, examples: examples.filter((e) => e.theme === theme) })).filter(
    (group) => group.examples.length > 0,
  );
}
