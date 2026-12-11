// GYM-156: the Débutant theme keeps the dark mode's backgrounds and texts, with a short vivid palette
// that stays readable (WCAG AA: 4.5:1 for text, 3:1 for components).
import { beginnerTheme, darkTheme, lightTheme, resolveTheme } from "../tokens";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("Débutant theme", () => {
  it("is the dark mode with vivid accents", () => {
    expect(resolveTheme("beginner")).toBe(beginnerTheme);
    expect(resolveTheme("dark")).toBe(darkTheme);
    expect(resolveTheme("light")).toBe(lightTheme);
    for (const key of ["background", "groupedBackground", "surface", "surfaceSecondary", "textPrimary", "separator"] as const) {
      expect(beginnerTheme[key]).toBe(darkTheme[key]);
    }
    expect(beginnerTheme.accent).not.toBe(darkTheme.accent);
  });

  it("keeps a short palette: at most 3 vivid colors besides the state colors", () => {
    const vivid = new Set([beginnerTheme.accent, beginnerTheme.success, beginnerTheme.positive, beginnerTheme.highlight]);
    expect(vivid.size).toBeLessThanOrEqual(3);
  });

  it("meets AA contrast on and around the vivid colors", () => {
    const t = beginnerTheme;
    expect(contrast(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5);
    for (const bg of [t.background, t.surface, t.surfaceSecondary]) {
      expect(contrast(t.accent, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.highlight, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.positive, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("does not change light and dark: highlight is their plain text color", () => {
    expect(lightTheme.highlight).toBe(lightTheme.textPrimary);
    expect(darkTheme.highlight).toBe(darkTheme.textPrimary);
  });
});
