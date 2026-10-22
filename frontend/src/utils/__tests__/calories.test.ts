import { formatEstimatedCalories, monthBounds } from "../calories";

describe("formatEstimatedCalories", () => {
  it("rounds to the kcal", () => {
    expect(formatEstimatedCalories(12.4)).toBe("12");
    expect(formatEstimatedCalories(12.5)).toBe("13");
  });

  it("returns null when nothing is estimable (never 0)", () => {
    expect(formatEstimatedCalories(null)).toBeNull();
    expect(formatEstimatedCalories(undefined)).toBeNull();
  });
});

describe("monthBounds", () => {
  it("covers the whole month, leap years included", () => {
    expect(monthBounds(2026, 10)).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(monthBounds(2028, 2)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });
});
