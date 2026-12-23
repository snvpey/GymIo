// GYM-156: the Débutant theme keeps the dark mode's backgrounds and texts, with a short vivid palette
// that stays readable (WCAG AA: 4.5:1 for text, 3:1 for components).
import { beginnerTheme, contrastRatio, darkTheme, lightTheme, resolveTheme, withAlpha } from "../tokens";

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

// GYM-181: custom theme from two colors, with shades, readable whatever the choice.
import { buildTheme, ensureContrast, withShades } from "../tokens";

const BACKGROUNDS = ["#FFFFFF", "#F2F2F7", "#D1D1D6", "#8E8E93", "#2C2C2E", "#000000", "#0B1426", "#FFF4E0", "#1A1020"];
const ACCENTS = ["#B6FF3B", "#3BE8B0", "#4A9EFF", "#FF9F0A", "#FF375F", "#BF5AF2", "#FFD60A", "#1C1C1E", "#F2F2F2", "#FFFFFF", "#000000", "#777777"];

describe("buildTheme", () => {
  it("stays readable (WCAG AA) for every background and accent", () => {
    for (const background of BACKGROUNDS) {
      for (const accent of ACCENTS) {
        const t = buildTheme({ background, accent });
        const where = `${background} + ${accent}`;
        expect([where, contrast(t.textPrimary, t.background) >= 4.5]).toEqual([where, true]);
        expect([where, contrast(t.textPrimary, t.surface) >= 4.5]).toEqual([where, true]);
        expect([where, contrast(t.textSecondary, t.surface) >= 4.5]).toEqual([where, true]);
        expect([where, contrast(t.accent, t.surface) >= 3]).toEqual([where, true]);
        expect([where, contrast(t.onAccent, t.accent) >= 4.5]).toEqual([where, true]);
        expect([where, contrast(t.highlight, t.surface) >= 4.5]).toEqual([where, true]);
      }
    }
  });

  it("is not monochrome: four distinct accent shades and stepped surfaces", () => {
    for (const background of BACKGROUNDS) {
      for (const accent of ACCENTS) {
        const t = buildTheme({ background, accent });
        expect(new Set([t.accentSubtle, t.accentMuted, t.accent, t.accentStrong]).size).toBe(4);
        expect(new Set([t.surface, t.surfaceSecondary, t.surfaceRaised]).size).toBe(3);
      }
    }
  });

  it("keeps the picked accent when it already reads, and red and orange as safety colors", () => {
    const t = buildTheme({ background: "#000000", accent: "#B6FF3B" });
    expect(t.accent).toBe("#B6FF3B");
    expect(t.error).toBe("#FF453A");
    expect(buildTheme({ background: "#FFFFFF", accent: "#4A9EFF" }).error).toBe("#D70015");
  });

  it("falls back on safe colors when a value is not a color", () => {
    const t = buildTheme({ background: "nope", accent: "also nope" });
    expect(t.background).toBe("#000000");
    expect(contrast(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it("pushes an unreadable color until it reaches the ratio", () => {
    const adjusted = ensureContrast("#FFFF00", "#FFFFFF", 3);
    expect(contrast(adjusted, "#FFFFFF")).toBeGreaterThanOrEqual(3);
    expect(ensureContrast("#000000", "#FFFFFF", 3)).toBe("#000000");
  });
});

describe("preset themes with shades (GYM-181)", () => {
  it("keeps their hand-picked colors and adds four distinct accent shades", () => {
    expect(lightTheme.background).toBe("#FFFFFF");
    expect(darkTheme.accent).toBe("#F2F2F2");
    expect(beginnerTheme.accent).toBe("#B6FF3B");
    for (const t of [lightTheme, darkTheme, beginnerTheme]) {
      expect(new Set([t.accentSubtle, t.accentMuted, t.accent, t.accentStrong]).size).toBe(4);
    }
    expect(withShades({ ...beginnerTheme }).accentMuted).toBe(beginnerTheme.accentMuted);
  });
});

describe("chart color (GYM-211)", () => {
  it("reads on the surfaces and is never the red or the orange", () => {
    for (const t of [lightTheme, darkTheme, beginnerTheme]) {
      for (const bg of [t.surface, t.surfaceSecondary]) {
        expect(contrast(t.chart, bg)).toBeGreaterThanOrEqual(3);
      }
      expect([t.error, t.warning]).not.toContain(t.chart);
    }
  });
});

describe("categorical palette (GYM-229)", () => {
  const themes = { light: lightTheme, dark: darkTheme, beginner: beginnerTheme };

  it.each(Object.entries(themes))("has six colors readable on the cards in %s, none red or orange", (_, theme) => {
    expect(theme.categorical).toHaveLength(6);
    for (const color of theme.categorical) {
      expect(contrastRatio(color, theme.surface)).toBeGreaterThanOrEqual(3);
      expect(color).not.toBe(theme.error);
      expect(color).not.toBe(theme.warning);
    }
  });

  it("starts with the lime and mint of Débutant", () => {
    expect(beginnerTheme.categorical.slice(0, 2)).toEqual([beginnerTheme.accent, beginnerTheme.positive]);
  });

  it("is derived for a custom theme too", () => {
    const custom = buildTheme({ background: "#101820", accent: "#FEE715" });
    expect(custom.categorical).toHaveLength(6);
    for (const color of custom.categorical) expect(contrastRatio(color, custom.surface)).toBeGreaterThanOrEqual(3);
  });
});

describe("withAlpha (GYM-237)", () => {
  it("adds the opacity as two hex digits", () => {
    expect(withAlpha("#23845B", 0x22 / 255)).toBe("#23845B22");
    expect(withAlpha("#fff", 1)).toBe("#FFFFFFFF");
    expect(withAlpha("#000000", 0)).toBe("#00000000");
  });

  it("replaces an alpha already there and leaves a non-hex value unchanged", () => {
    expect(withAlpha("#23845B80", 0.5)).toBe("#23845B80");
    expect(withAlpha("rgba(0,0,0,0.5)", 0.2)).toBe("rgba(0,0,0,0.5)");
  });
});
