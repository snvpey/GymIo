/**
 * Design tokens inspired by Apple's iOS system colors and type scale
 * (Besoin.txt section 81 — simplicité, hiérarchie visuelle claire, sensation
 * premium). Components must never hardcode colors/spacing/radii — always
 * read through these tokens so light/dark mode applies automatically.
 */

export type ThemeMode = "light" | "dark";
/** GYM-156: the palette. "beginner" is the dark mode with vivid accents, its mode stays "dark". */
export type ThemeName = ThemeMode | "beginner";

export interface ThemeTokens {
  background: string;
  groupedBackground: string;
  surface: string;
  surfaceSecondary: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  separator: string;
  border: string;
  accent: string;
  success: string;
  warning: string;
  error: string;
  onAccent: string;
  /** GYM-136: state color for "done / valid / available" (green), next to warning and error. */
  positive: string;
  /** GYM-156: numbers worth celebrating (records, streak). Plain text color except in Débutant. */
  highlight: string;
  /**
   * GYM-211: bars and lines of the charts. Never red or orange (kept for the muscle states, the
   * destructive actions and a downward trend); at least 3:1 on the surfaces.
   */
  chart: string;
  /**
   * GYM-181: shades of the accent, so a screen is not a single flat accent on a flat background.
   * accentStrong: deeper (darker on a light background, brighter on a dark one) for emphasis;
   * accentMuted: half-way to the background, for secondary states and mid levels;
   * accentSubtle: a tinted background (pills, tracks, empty cells, selected rows).
   */
  accentStrong: string;
  accentMuted: string;
  accentSubtle: string;
  /** GYM-181: a surface one step above `surface` (cards on cards, pressed rows). */
  surfaceRaised: string;
  /**
   * GYM-229 (palette proposed by the GYM-228 analysis): secondary colors for icon tiles,
   * categories, badges and secondary charts, at least 3:1 on `surface`. Never for the main action
   * (accent) and never red or orange (muscle states, destructive actions).
   */
  categorical: string[];
}

/** The tokens every palette sets by hand; the shades are derived from them (see withShades). */
export type BaseThemeTokens = Omit<ThemeTokens, "accentStrong" | "accentMuted" | "accentSubtle" | "surfaceRaised" | "categorical">;

/** GYM-229: blue, indigo, green, teal, purple, brown (the iOS settings tiles, without red or orange). */
export const CATEGORICAL_BASE = ["#0A84FF", "#5856D6", "#248A3D", "#0E7C86", "#AF52DE", "#8E6E4E"] as const;

// ---------------------------------------------------------------------------------------------
// GYM-181: small color toolkit (hex <-> HSL, mixing, WCAG contrast), no dependency.
// ---------------------------------------------------------------------------------------------

/** "#RGB", "#RRGGBB" or "#RRGGBBAA" -> [r, g, b] in 0..255 (alpha is ignored). Null if not a color. */
export function parseHex(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim());
  if (!match) return null;
  let body = match[1];
  if (body.length === 3) body = body.split("").map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(body.slice(i, i + 2), 16)) as [number, number, number];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/**
 * GYM-237: `color` with an opacity of `alpha` (0..1), as "#RRGGBBAA". Replaces the two hex digits
 * once glued by hand after a color (`${color}22`), which broke on a color that was not "#RRGGBB".
 * A value that is not a hex color is returned unchanged.
 */
export function withAlpha(color: string, alpha: number): string {
  const rgb = parseHex(color);
  if (!rgb) return color;
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255).toString(16).padStart(2, "0").toUpperCase();
  return `${toHex(rgb)}${a}`;
}

/** Mixes two colors, t = 0 gives `a`, t = 1 gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const ca = parseHex(a) ?? [0, 0, 0];
  const cb = parseHex(b) ?? [0, 0, 0];
  return toHex([0, 1, 2].map((i) => ca[i] + (cb[i] - ca[i]) * t) as [number, number, number]);
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex) ?? [0, 0, 0];
  const channel = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** WCAG contrast ratio, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function isLightColor(hex: string): boolean {
  // Mid-grey (#777) is the turning point where black and white text read about the same.
  return relativeLuminance(hex) > 0.18;
}

/**
 * Moves `color` toward black or white (whichever is further from `background`) until it reaches
 * `minRatio` against it, so a chosen color always stays readable. Returns it unchanged if it already does.
 */
export function ensureContrast(color: string, background: string, minRatio: number): string {
  if (contrastRatio(color, background) >= minRatio) return color;
  const target = isLightColor(background) ? "#000000" : "#FFFFFF";
  for (let step = 1; step <= 20; step++) {
    const candidate = mix(color, target, step / 20);
    if (contrastRatio(candidate, background) >= minRatio) return candidate;
  }
  return target;
}

/** Text color that reads best on `background`: black or white. */
function onColor(background: string): string {
  return contrastRatio("#000000", background) >= contrastRatio("#FFFFFF", background) ? "#000000" : "#FFFFFF";
}

/** GYM-181: adds the accent and surface shades to a hand-written palette. */
export function withShades(base: BaseThemeTokens): ThemeTokens {
  const light = isLightColor(base.background);
  // Deeper accent: toward black on a light background, toward white on a dark one.
  const accentStrong = mix(base.accent, light ? "#000000" : "#FFFFFF", 0.3);
  return {
    ...base,
    accentStrong: contrastRatio(accentStrong, base.accent) < 1.15 ? mix(base.accent, light ? "#FFFFFF" : "#000000", 0.25) : accentStrong,
    accentMuted: mix(base.accent, base.surface, 0.45),
    accentSubtle: mix(base.accent, base.surface, 0.84),
    surfaceRaised: mix(base.surface, base.textPrimary, light ? 0.04 : 0.07),
    categorical: CATEGORICAL_BASE.map((color) => ensureContrast(color, base.surface, 3)),
  };
}

// iOS system colors (adaptive light/dark), per Apple HIG.
export const lightTheme: ThemeTokens = withShades({
  background: "#FFFFFF",
  groupedBackground: "#F2F2F7",
  surface: "#FFFFFF",
  surfaceSecondary: "#F2F2F7",
  textPrimary: "#000000",
  textSecondary: "#3C3C43B3", // secondaryLabel (60% opacity)
  textTertiary: "#3C3C4380", // tertiaryLabel (50% opacity)
  separator: "#3C3C4336", // separator (~21% opacity)
  border: "#3C3C4336",
  accent: "#1C1C1E", // near-black — buttons/tabs/chips prioritize black+white+gray over color
  success: "#1C1C1E", // same near-black — the success checkmark follows the same monochrome priority
  warning: "#FF9500", // systemOrange
  error: "#FF3B30", // systemRed — kept: red for destructive actions is a safety convention
  onAccent: "#FFFFFF",
  positive: "#23845B",
  highlight: "#000000",
  chart: "#0B7A8F",
});

export const darkTheme: ThemeTokens = withShades({
  background: "#000000",
  groupedBackground: "#000000",
  surface: "#1C1C1E",
  surfaceSecondary: "#2C2C2E",
  textPrimary: "#FFFFFF",
  textSecondary: "#EBEBF599", // secondaryLabel dark (60% opacity)
  textTertiary: "#EBEBF54D", // tertiaryLabel dark (30% opacity)
  separator: "#54545899",
  border: "#54545899",
  accent: "#F2F2F2", // near-white — mirrors the light theme's near-black priority
  success: "#F2F2F2",
  warning: "#FF9F0A",
  error: "#FF453A",
  positive: "#30D158",
  onAccent: "#000000", // black text on the near-white accent — was hardcoded #FFFFFF, unreadable here
  highlight: "#FFFFFF",
  chart: "#5AC8E0",
});

// GYM-156: dark backgrounds and texts, a short vivid palette to motivate someone who starts out.
// Two vivid colors, one role each (GYM-136 keeps accents scarce):
// - accent, electric lime: what pushes forward (main button, session progress, validated sets,
//   today in the calendar), with black text on it;
// - positive and highlight, mint: what is earned ("done" states, records, streak of active days).
// Achievements keep their per-category colors, already vivid in every theme.
// Contrast (WCAG AA, checked in tokens.test.ts): black on lime 17:1, lime on surface 14:1,
// mint on surface 11:1.
// GYM-181: the lime now comes with its own shades too (deeper lime, muted lime, lime-tinted fills).
const beginnerBase: ThemeTokens = withShades({
  ...darkTheme,
  accent: "#B6FF3B",
  success: "#B6FF3B",
  onAccent: "#000000",
  positive: "#3BE8B0",
  highlight: "#3BE8B0",
  chart: "#3BE8B0",
});

/** GYM-229: in Débutant the categories start with its lime and mint. */
export const beginnerTheme: ThemeTokens = {
  ...beginnerBase,
  categorical: [beginnerBase.accent, beginnerBase.positive, ...beginnerBase.categorical.slice(0, 4)],
};

/** GYM-181: the two colors a user picks for a custom theme. */
export interface CustomThemeColors {
  background: string;
  accent: string;
}

/**
 * GYM-181: a full palette from two colors. Light or dark text is chosen from the background; the
 * surfaces are steps of the background slightly tinted with the accent; the accent is nudged until
 * it reads on the surfaces (3:1, WCAG for components) and gets its shades. Red and orange stay the
 * fixed safety colors.
 */
export function buildTheme({ background, accent }: CustomThemeColors): ThemeTokens {
  const bg = parseHex(background) ? background.toUpperCase() : "#000000";
  const light = isLightColor(bg);
  const tinted = parseHex(accent) ? accent.toUpperCase() : light ? "#1C1C1E" : "#F2F2F2";
  const textPrimary = light ? "#000000" : "#FFFFFF";
  const step = (amount: number) => mix(mix(bg, textPrimary, amount), tinted, 0.03);
  const surface = light ? mix(bg, tinted, 0.02) : step(0.08);
  const surfaceSecondary = light ? step(0.06) : step(0.15);
  const groupedBackground = light ? step(0.04) : bg;
  const accentOnSurface = ensureContrast(tinted, surface, 3);
  const highlight = ensureContrast(mix(accentOnSurface, textPrimary, 0.15), surface, 4.5);
  return withShades({
    background: bg,
    groupedBackground,
    surface,
    surfaceSecondary,
    textPrimary,
    // Mid-grey backgrounds leave little room: secondary texts are pushed back toward full contrast if needed.
    textSecondary: ensureContrast(mix(textPrimary, surface, 0.4), surface, 4.5),
    textTertiary: ensureContrast(mix(textPrimary, surface, 0.62), surface, 3),
    separator: mix(textPrimary, surface, 0.8),
    border: mix(textPrimary, surface, 0.8),
    accent: accentOnSurface,
    success: accentOnSurface,
    warning: light ? "#C75F00" : "#FF9F0A",
    error: light ? "#D70015" : "#FF453A",
    onAccent: onColor(accentOnSurface),
    positive: light ? "#23845B" : "#30D158",
    highlight,
    chart: accentOnSurface,
  });
}

export function resolveTheme(name: ThemeName | "custom", custom?: CustomThemeColors): ThemeTokens {
  if (name === "custom" && custom) return buildTheme(custom);
  if (name === "beginner") return beginnerTheme;
  return name === "dark" ? darkTheme : lightTheme;
}

// Apple HIG spacing — a small consistent scale, generous by default.
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

// Apple HIG corner radii — continuous-curvature feel (buttons, cards, chips).
export const radius = {
  sm: 8,
  md: 12,
  lg: 20, // matches Figma's --radius/lg design token (was 16)
  pill: 999,
};

// iOS type scale (San Francisco is already the RN default system font on iOS).
export const typography = {
  largeTitle: { fontSize: 34, fontWeight: "700" as const },
  title: { fontSize: 22, fontWeight: "700" as const },
  headline: { fontSize: 17, fontWeight: "600" as const },
  body: { fontSize: 17, fontWeight: "400" as const },
  callout: { fontSize: 15, fontWeight: "400" as const },
  caption: { fontSize: 13, fontWeight: "400" as const },
  // GYM-135: smallest size allowed in the app (legends, attributions). Nothing goes below 12.
  footnote: { fontSize: 12, fontWeight: "500" as const },
  // Big numbers (stats, counters).
  keyFigure: { fontSize: 40, fontWeight: "700" as const },
};
