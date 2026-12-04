import { describe, expect, it } from "@jest/globals";
import { completedExerciseCount, plannedSetCount } from "@/sessions/sessionProgress";

describe("plannedSetCount", () => {
  it("uses the workout's target sets when declared", () => {
    expect(plannedSetCount(1, 3)).toBe(3);
  });

  it("falls back to the sets already done, then to 1", () => {
    expect(plannedSetCount(2, 0)).toBe(2);
    expect(plannedSetCount(0, 0)).toBe(1);
  });
});

describe("completedExerciseCount", () => {
  it("does not count an exercise with only some of its planned sets done", () => {
    const exercises = [
      { doneSets: 1, targetSets: 3 },
      { doneSets: 0, targetSets: 3 },
      { doneSets: 0, targetSets: 3 },
    ];
    expect(completedExerciseCount(exercises)).toBe(0);
  });

  it("counts an exercise once all its planned sets are done", () => {
    const exercises = [
      { doneSets: 3, targetSets: 3 },
      { doneSets: 1, targetSets: 3 },
      { doneSets: 0, targetSets: 3 },
    ];
    expect(completedExerciseCount(exercises)).toBe(1);
  });

  it("counts an exercise without target sets as soon as one set is done", () => {
    expect(completedExerciseCount([{ doneSets: 1, targetSets: 0 }, { doneSets: 0, targetSets: 0 }])).toBe(1);
  });
});
