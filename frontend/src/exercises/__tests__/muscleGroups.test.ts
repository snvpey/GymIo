// GYM-206: the Exercises section groups the catalog by muscle group (primary muscles) and shows
// the equipment read from the catalog code, never a guess for user-created exercises.
import type { ExerciseSummary, MuscleTarget } from "@/services/exerciseService";
import { exerciseEquipment, exercisesInGroup, groupExercises, MUSCLE_GROUPS } from "../muscleGroups";

function exercise(code: string, muscles: MuscleTarget[], systemExercise = true): ExerciseSummary {
  return {
    id: code,
    code,
    name: code,
    systemExercise,
    movementType: null,
    measurementProfiles: ["WEIGHTED_REPS"],
    muscles,
    photoUrl: null,
    videoUrl: null,
    mediaAttribution: null,
  };
}

const primary = (muscleCode: string): MuscleTarget => ({ muscleCode, role: "PRIMARY" });
const secondary = (muscleCode: string): MuscleTarget => ({ muscleCode, role: "SECONDARY" });

describe("muscle groups", () => {
  const bench = exercise("OG_0025_BARBELL_BENCH_PRESS", [primary("CHEST"), secondary("TRICEPS")]);
  const row = exercise("OG_0027_BARBELL_BENT_OVER_ROW", [primary("UPPER_BACK"), primary("LATS")]);
  const squat = exercise("OG_0043_BARBELL_FULL_SQUAT", [primary("QUADRICEPS"), primary("GLUTES")]);
  const curl = exercise("OG_0294_DUMBBELL_BICEPS_CURL", [primary("BICEPS")]);

  it("covers every catalog muscle once", () => {
    const muscles = MUSCLE_GROUPS.flatMap((g) => g.muscles);
    expect(new Set(muscles).size).toBe(muscles.length);
    expect(muscles).toEqual(
      expect.arrayContaining(["CHEST", "LATS", "UPPER_BACK", "LOWER_BACK", "SHOULDERS", "BICEPS", "TRICEPS", "QUADRICEPS", "GLUTES", "ABS"]),
    );
  });

  it("files an exercise under the groups of its primary muscles only", () => {
    const chest = MUSCLE_GROUPS.find((g) => g.key === "CHEST")!;
    const arms = MUSCLE_GROUPS.find((g) => g.key === "ARMS")!;
    expect(exercisesInGroup([bench, row, curl], chest)).toEqual([bench]);
    // The bench press works the triceps only as a secondary muscle.
    expect(exercisesInGroup([bench, row, curl], arms)).toEqual([curl]);
  });

  it("lists non-empty groups in a fixed order, an exercise in each of its groups", () => {
    const groups = groupExercises([squat, curl, bench, row]);
    expect(groups.map((g) => g.group.key)).toEqual(["CHEST", "BACK", "ARMS", "LEGS", "GLUTES"]);
    expect(groups.find((g) => g.group.key === "LEGS")!.exercises).toEqual([squat]);
    expect(groups.find((g) => g.group.key === "GLUTES")!.exercises).toEqual([squat]);
  });
});

describe("exerciseEquipment", () => {
  it("reads the equipment from the catalog code", () => {
    expect(exerciseEquipment(exercise("OG_0025_BARBELL_BENCH_PRESS", []))).toBe("barbell");
    expect(exerciseEquipment(exercise("OG_0446_EZ_BARBELL_CURL", []))).toBe("barbell");
    expect(exerciseEquipment(exercise("OG_0294_DUMBBELL_BICEPS_CURL", []))).toBe("dumbbell");
    expect(exerciseEquipment(exercise("OG_0150_CABLE_CROSSOVER", []))).toBe("cable");
    expect(exerciseEquipment(exercise("OG_0577_LEVER_LEG_EXTENSION", []))).toBe("machine");
    expect(exerciseEquipment(exercise("OG_0748_SMITH_SQUAT", []))).toBe("machine");
    expect(exerciseEquipment(exercise("OG_0549_KETTLEBELL_SWING", []))).toBe("kettlebell");
    expect(exerciseEquipment(exercise("OG_0980_BAND_PULL_APART", []))).toBe("band");
  });

  it("says no equipment for the hand-picked body weight exercises", () => {
    expect(exerciseEquipment(exercise("OG_0662_PUSH_UP", []))).toBe("none");
  });

  it("shows nothing when the code does not tell, or for a user-created exercise", () => {
    expect(exerciseEquipment(exercise("OG_0001_SIDE_PLANK_HOLD", []))).toBeNull();
    expect(exerciseEquipment(exercise("CUSTOM_DUMBBELL_THING", [], false))).toBeNull();
  });
});
