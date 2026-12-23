import { describe, expect, it } from "@jest/globals";
import { completedExerciseCount, externalVolumeKg, isRecordSession, plannedSetCount } from "@/sessions/sessionProgress";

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

describe("externalVolumeKg (GYM-237)", () => {
  it("sums reps x load over the sets that have both", () => {
    const exercises = [
      { sets: [{ repetitions: 10, externalLoadKg: 60 }, { repetitions: 8, externalLoadKg: 62.5 }] },
      { sets: [{ repetitions: 12, externalLoadKg: null }, { repetitions: null, externalLoadKg: 20 }] },
    ];
    expect(externalVolumeKg(exercises)).toBe(1100);
  });

  it("is null, never 0, without any loaded set", () => {
    expect(externalVolumeKg([{ sets: [{ repetitions: 15, externalLoadKg: null }] }])).toBeNull();
    expect(externalVolumeKg([{ sets: [{ repetitions: 15, externalLoadKg: 0 }] }])).toBeNull();
    expect(externalVolumeKg([])).toBeNull();
  });
});

describe("isRecordSession (GYM-237)", () => {
  const startedAt = "2026-12-23T18:00:00Z";
  it("is a record when the session beats every earlier one", () => {
    const points = [
      { sessionStartedAt: "2026-12-10T18:00:00Z", value: 90 },
      { sessionStartedAt: "2026-12-16T18:00:00.000Z", value: 95 },
      { sessionStartedAt: "2026-12-23T18:00:00.000Z", value: 97.5 },
    ];
    expect(isRecordSession(points, startedAt)).toBe(true);
  });

  it("is no record when equal or below, for a first time, or when the session has no point", () => {
    expect(isRecordSession([{ sessionStartedAt: "2026-12-10T18:00:00Z", value: 100 }, { sessionStartedAt: startedAt, value: 100 }], startedAt)).toBe(false);
    expect(isRecordSession([{ sessionStartedAt: startedAt, value: 100 }], startedAt)).toBe(false);
    expect(isRecordSession([{ sessionStartedAt: "2026-12-10T18:00:00Z", value: 80 }], startedAt)).toBe(false);
  });

  it("ignores the sessions after this one", () => {
    const points = [
      { sessionStartedAt: "2026-12-10T18:00:00Z", value: 90 },
      { sessionStartedAt: startedAt, value: 92 },
      { sessionStartedAt: "2026-12-24T18:00:00Z", value: 120 },
    ];
    expect(isRecordSession(points, startedAt)).toBe(true);
  });
});
