// GYM-237: a validated set and the progress of the live session use the positive color, never
// the black or white accent, in every theme.
import { describe, expect, it } from "@jest/globals";
import { beginnerTheme, darkTheme, lightTheme, withAlpha } from "@/theme/tokens";
import { sessionDoneColors, setRowColors } from "@/sessions/sessionColors";

describe.each([
  ["light", lightTheme],
  ["dark", darkTheme],
  ["beginner", beginnerTheme],
])("set row colors (%s)", (_name, tokens) => {
  it("fills a validated set with a light positive and a positive check", () => {
    const colors = setRowColors(true, tokens);
    expect(colors.fill).toBe(withAlpha(tokens.positive, 0.18));
    expect(colors.checkBackground).toBe(tokens.positive);
    expect(colors.checkBackground).not.toBe(tokens.accent);
    expect(colors.text).toBe(tokens.textPrimary);
  });

  it("keeps a set not validated neutral", () => {
    const colors = setRowColors(false, tokens);
    expect(colors.checkBackground).toBe(tokens.surfaceSecondary);
    expect(colors.box).toBe(tokens.surfaceSecondary);
  });

  it("draws the progress bar and the done check in positive", () => {
    expect(sessionDoneColors(tokens)).toMatchObject({ progress: tokens.positive, doneBadge: tokens.positive });
  });
});
