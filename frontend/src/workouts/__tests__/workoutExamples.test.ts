import fr from "@/i18n/fr-FR";
import { EXAMPLE_THEMES, WORKOUT_EXAMPLES, buildWorkoutFromExample, examplesByTheme, examplesInDisplayOrder } from "../workoutExamples";

function translationExists(key: string): boolean {
  let node: unknown = fr;
  for (const part of key.split(".")) {
    if (node == null || typeof node !== "object") return false;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" && node.length > 0;
}

describe("workout examples (GYM-150)", () => {
  it("have unique keys, a translated name and focus, and catalog codes", () => {
    const keys = WORKOUT_EXAMPLES.map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const example of WORKOUT_EXAMPLES) {
      expect(translationExists(example.nameKey)).toBe(true);
      expect(translationExists(example.focusKey)).toBe(true);
      expect(example.exercises.length).toBeGreaterThan(0);
      for (const item of example.exercises) {
        expect(item.code).toMatch(/^OG_\d{4}_[A-Z0-9_]+$/);
        expect(item.sets).toBeGreaterThan(0);
      }
    }
  });

  it("builds a workout in the example order, skipping codes the backend did not find, with no rest time", () => {
    const example = WORKOUT_EXAMPLES[0];
    const [first, , third] = example.exercises;
    const input = buildWorkoutFromExample(example, "Mon full body", [
      { id: "id-3", code: third.code, measurementProfiles: ["WEIGHTED_REPS"] },
      { id: "id-1", code: first.code, measurementProfiles: ["WEIGHTED_REPS"] },
    ]);

    expect(input.name).toBe("Mon full body");
    expect(input.estimatedDurationMinutes).toBe(example.estimatedDurationMinutes);
    expect(input.exercises.map((e) => e.exerciseId)).toEqual(["id-1", "id-3"]);
    expect(input.exercises[0]).toMatchObject({ targetSets: first.sets, targetReps: first.reps, restSeconds: null });
  });

  it("gives a timed exercise a duration target instead of reps", () => {
    const example = WORKOUT_EXAMPLES[0];
    const input = buildWorkoutFromExample(example, "x", [
      { id: "plank", code: example.exercises[0].code, measurementProfiles: ["TIME"] },
    ]);
    expect(input.exercises[0]).toMatchObject({ targetReps: null, targetDurationSeconds: 30 });
  });

  it("lists beginner-friendly examples first", () => {
    const ordered = examplesInDisplayOrder();
    const firstOther = ordered.findIndex((e) => !e.beginnerFriendly);
    expect(ordered.slice(0, firstOther).every((e) => e.beginnerFriendly)).toBe(true);
    expect(ordered).toHaveLength(WORKOUT_EXAMPLES.length);
  });

  it("groups the examples by theme, in theme order, every example once and no empty theme (GYM-227)", () => {
    const groups = examplesByTheme();
    expect(groups.map((g) => g.theme)).toEqual(EXAMPLE_THEMES.filter((theme) => WORKOUT_EXAMPLES.some((e) => e.theme === theme)));
    expect(groups.flatMap((g) => g.examples.map((e) => e.key)).sort()).toEqual(WORKOUT_EXAMPLES.map((e) => e.key).sort());
    for (const group of groups) {
      expect(group.examples.length).toBeGreaterThan(0);
      expect(translationExists(`workouts.exampleThemes.${group.theme}`)).toBe(true);
      expect(translationExists(`workouts.exampleThemes.${group.theme}Description`)).toBe(true);
    }
    expect(examplesByTheme(WORKOUT_EXAMPLES.filter((e) => e.theme === "core")).map((g) => g.theme)).toEqual(["core"]);
  });
});
