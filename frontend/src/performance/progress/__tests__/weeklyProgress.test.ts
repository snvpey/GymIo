import { WeekProgress, barHeights, goalRatio, mondayOf, trainingLog, trend } from "../weeklyProgress";

const week = (weekStart: string, sessions: number | null, durationSeconds: number | null = null, volumeKg: number | null = null): WeekProgress => ({
  weekStart,
  sessions,
  durationSeconds,
  volumeKg,
});

describe("Progrès helpers (GYM-211)", () => {
  it("finds the Monday of any day", () => {
    expect(mondayOf("2026-12-20")).toBe("2026-12-14"); // Sunday
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    expect(mondayOf("2026-12-16")).toBe("2026-12-14");
  });

  it("marks the trained days of the current and previous week", () => {
    const log = trainingLog(["2026-12-08", "2026-12-14", "2026-12-16"], "2026-12-17");
    expect(log.previous).toEqual([false, true, false, false, false, false, false]);
    expect(log.current).toEqual([true, false, true, false, false, false, false]);
  });

  it("compares the last 4 finished weeks with the 4 before, ignoring the current week", () => {
    const weeks = [1, 1, 1, 1, 3, 3, 3, 3, 0].map((sessions, index) => week(`w${index}`, sessions));
    expect(trend(weeks, "sessions")).toBe("up");
    const down = [3, 3, 3, 3, 1, 1, 1, 1, 9].map((sessions, index) => week(`w${index}`, sessions));
    expect(trend(down, "sessions")).toBe("down");
    const flat = [2, 2, 2, 2, 2, 2, 2, 2, 0].map((sessions, index) => week(`w${index}`, sessions));
    expect(trend(flat, "sessions")).toBeNull();
  });

  it("has no trend without data on one side (weeks before the account)", () => {
    const weeks = [null, null, null, null, 2, 3, 2, 3, 1].map((sessions, index) => week(`w${index}`, sessions));
    expect(trend(weeks, "sessions")).toBeNull();
    expect(trend(weeks, "volume")).toBeNull();
  });

  it("scales the bars and keeps weeks without data empty, never 0", () => {
    expect(barHeights([week("a", null), week("b", 0), week("c", 2), week("d", 4)], "sessions")).toEqual([null, 0, 0.5, 1]);
    expect(barHeights([week("a", 0), week("b", 0)], "sessions")).toEqual([0, 0]);
  });

  it("measures the weekly goal only when there is one", () => {
    expect(goalRatio(2, 4)).toBe(0.5);
    expect(goalRatio(6, 4)).toBe(1);
    expect(goalRatio(2, null)).toBeNull();
    expect(goalRatio(null, 3)).toBeNull();
  });
});
