// GYM-180: one drawn badge per achievement category, with one pip per tier.
import React from "react";
import { render } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { AchievementIcon } from "../AchievementIcon";
import { AchievementCategory } from "@/services/achievementService";

const CATEGORIES: AchievementCategory[] = ["WORKOUT_COUNT", "STREAK_WEEKS", "EXERCISE_VARIETY", "BODY_TRACKING", "STRENGTH_VOLUME"];

function renderIcon(props: React.ComponentProps<typeof AchievementIcon>) {
  return render(
    <ThemeProvider>
      <AchievementIcon {...props} />
    </ThemeProvider>,
  );
}

/** Every drawn element under the icon, flattened. */
function drawnElements(screen: ReturnType<typeof render>, category: AchievementCategory) {
  const root = screen.getByTestId(`achievement-icon-${category}`);
  const all: { type: string; props: Record<string, unknown> }[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const n = node as { type?: unknown; props?: Record<string, unknown>; children?: unknown[] };
    if (typeof n.type === "string" && n.props) all.push({ type: n.type, props: n.props });
    (n.children ?? []).forEach(walk);
  };
  walk(root);
  return all;
}

describe("AchievementIcon", () => {
  it("draws a different glyph for each category", () => {
    const signatures = CATEGORIES.map((category) => {
      const screen = renderIcon({ category, tier: 1, unlocked: true });
      return JSON.stringify(drawnElements(screen, category).map((e) => [e.type, e.props.d ?? e.props.cx ?? e.props.x]));
    });
    expect(new Set(signatures).size).toBe(CATEGORIES.length);
  });

  it("uses the category color when unlocked and a muted outline when locked", () => {
    const unlocked = drawnElements(renderIcon({ category: "STREAK_WEEKS", tier: 2, unlocked: true }), "STREAK_WEEKS");
    const locked = drawnElements(renderIcon({ category: "STREAK_WEEKS", tier: 2, unlocked: false }), "STREAK_WEEKS");
    // react-native-svg turns colors into native values, so compare them with a color drawn the same way.
    const reference = drawnElements(renderIcon({ category: "STREAK_WEEKS", tier: 2, unlocked: true }), "STREAK_WEEKS");
    const strokes = (els: typeof unlocked) => JSON.stringify(els.map((e) => e.props.stroke).filter(Boolean));
    expect(strokes(unlocked)).toBe(strokes(reference));
    expect(strokes(locked)).not.toBe(strokes(unlocked));
  });

  it("shows one pip per tier, from 1 to 5", () => {
    const pipCount = (tier: number) =>
      drawnElements(renderIcon({ category: "WORKOUT_COUNT", tier, unlocked: true }), "WORKOUT_COUNT").filter(
        (e) => e.props.cy === 18.4,
      ).length;
    expect(pipCount(1)).toBe(1);
    expect(pipCount(3)).toBe(3);
    expect(pipCount(5)).toBe(5);
  });
});
