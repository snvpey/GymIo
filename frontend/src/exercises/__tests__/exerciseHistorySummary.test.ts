import { formatSeconds, formatSet, recordLines } from "../ExerciseHistorySummary";

const emptySet = { repetitions: null, durationSeconds: null, externalLoadKg: null, bodyWeightAtSetKg: null, estimatedTotalLoadKg: null };
const labels = { maxLoad: "Charge max", oneRepMax: "1RM estimé", maxReps: "Reps max", maxDuration: "Durée max", reps: "reps" };

describe("formatSeconds", () => {
  it("keeps seconds under a minute", () => expect(formatSeconds(45)).toBe("45 s"));
  it("switches to m:ss from one minute", () => expect(formatSeconds(65)).toBe("1:05"));
});

describe("formatSet", () => {
  it("writes load and reps like a logbook", () => {
    expect(formatSet({ ...emptySet, externalLoadKg: 60, repetitions: 8 }, "reps")).toBe("60 kg × 8");
  });
  it("writes bodyweight reps with their unit", () => {
    expect(formatSet({ ...emptySet, repetitions: 12 }, "reps")).toBe("12 reps");
  });
  it("writes timed sets", () => {
    expect(formatSet({ ...emptySet, durationSeconds: 45 }, "reps")).toBe("45 s");
    expect(formatSet({ ...emptySet, externalLoadKg: 20, durationSeconds: 45 }, "reps")).toBe("20 kg × 45 s");
  });
  it("ignores an empty set", () => expect(formatSet(emptySet, "reps")).toBeNull());
});

describe("recordLines", () => {
  it("skips records with no data instead of showing zeros", () => {
    const lines = recordLines(
      {
        maxExternalLoadKg: 80,
        maxRepetitions: null,
        maxDurationSeconds: 0,
        maxVolumeExternalLoadKg: null,
        maxVolumeTotalEstimatedKg: null,
        maxEstimatedOneRepMaxKg: 92.5,
      },
      labels,
    );
    expect(lines).toEqual([
      { label: "Charge max", value: "80 kg" },
      { label: "1RM estimé", value: "92,5 kg" },
    ]);
  });
});
