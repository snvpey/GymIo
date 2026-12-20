import { GOAL_RULES, NO_GOALS, hasAnyGoal, stepGoal } from "../sessionGoals";

describe("session goals (GYM-212)", () => {
  it("starts a goal at a sensible value on the first +", () => {
    expect(stepGoal("sessionsPerWeek", null, 1)).toBe(3);
    expect(stepGoal("sessionsPerMonth", null, 1)).toBe(12);
    expect(stepGoal("sessionsPerYear", null, 1)).toBe(150);
  });

  it("removes the goal below the minimum, and - does nothing without a goal", () => {
    expect(stepGoal("sessionsPerWeek", 1, -1)).toBeNull();
    expect(stepGoal("sessionsPerYear", 5, -1)).toBeNull();
    expect(stepGoal("sessionsPerWeek", null, -1)).toBeNull();
  });

  it("steps by the goal's size and stays under the API maximum", () => {
    expect(stepGoal("sessionsPerWeek", 3, 1)).toBe(4);
    expect(stepGoal("sessionsPerYear", 150, -1)).toBe(140);
    expect(stepGoal("sessionsPerWeek", GOAL_RULES.sessionsPerWeek.max, 1)).toBe(14);
    expect(stepGoal("sessionsPerYear", 395, 1)).toBe(400);
  });

  it("knows when at least one goal is set", () => {
    expect(hasAnyGoal(NO_GOALS)).toBe(false);
    expect(hasAnyGoal({ ...NO_GOALS, sessionsPerMonth: 8 })).toBe(true);
  });
});
