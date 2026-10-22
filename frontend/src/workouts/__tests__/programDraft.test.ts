import {
  addExercise,
  alternativesForDay,
  draftFromResult,
  moveExercise,
  removeDay,
  removeExercise,
  replaceExercise,
  toCreateProgramInput,
} from "../programDraft";
import { ProposedExercise, WorkoutBuilderResult } from "@/services/recommendationService";

const ex = (id: string): ProposedExercise => ({ exerciseId: id, code: id, name: id, movementType: null, score: 1 });

const result: WorkoutBuilderResult = {
  sessions: [
    { sessionIndex: 1, exercises: [ex("c"), ex("d")] },
    { sessionIndex: 0, exercises: [ex("a"), ex("b")] },
  ],
  warnings: [],
  alternatives: [ex("a"), ex("b"), ex("c"), ex("d"), ex("e")],
};

const ids = (exercises: ProposedExercise[]) => exercises.map((e) => e.exerciseId);

describe("programDraft", () => {
  it("orders days by session index", () => {
    const draft = draftFromResult(result);
    expect(draft.days.map((d) => ids(d.exercises))).toEqual([["a", "b"], ["c", "d"]]);
  });

  it("removes, moves and replaces without touching the original draft", () => {
    const draft = draftFromResult(result);
    expect(ids(removeExercise(draft, 0, 0).days[0].exercises)).toEqual(["b"]);
    expect(ids(moveExercise(draft, 0, 0, 1).days[0].exercises)).toEqual(["b", "a"]);
    expect(ids(moveExercise(draft, 0, 0, -1).days[0].exercises)).toEqual(["a", "b"]);
    expect(ids(replaceExercise(draft, 1, 1, ex("e")).days[1].exercises)).toEqual(["c", "e"]);
    expect(ids(draft.days[0].exercises)).toEqual(["a", "b"]);
  });

  it("does not add an exercise already in the day", () => {
    const draft = draftFromResult(result);
    expect(ids(addExercise(draft, 0, ex("a")).days[0].exercises)).toEqual(["a", "b"]);
    expect(ids(addExercise(draft, 0, ex("e")).days[0].exercises)).toEqual(["a", "b", "e"]);
  });

  it("lists alternatives not already used in the day", () => {
    const draft = draftFromResult(result);
    expect(ids(alternativesForDay(draft, 0, result.alternatives))).toEqual(["c", "d", "e"]);
  });

  it("builds the save payload and drops empty days", () => {
    let draft = draftFromResult(result);
    draft = removeExercise(removeExercise(draft, 1, 0), 1, 0);
    expect(toCreateProgramInput(draft, "  Haut du corps ", 45)).toEqual({
      name: "Haut du corps",
      estimatedDurationMinutes: 45,
      days: [{ exercises: [{ exerciseId: "a" }, { exerciseId: "b" }] }],
    });
    expect(removeDay(draft, 0).days).toHaveLength(1);
  });
});
