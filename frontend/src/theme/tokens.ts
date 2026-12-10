/**
 * Design tokens inspired by Apple's iOS system colors and type scale
 * (Besoin.txt section 81 — simplicité, hiérarchie visuelle claire, sensation
 * premium). Components must never hardcode colors/spacing/radii — always
 * read through these tokens so light/dark mode applies automatically.
 */

export type ThemeMode = "light" | "dark";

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
}

// iOS system colors (adaptive light/dark), per Apple HIG.
export const lightTheme: ThemeTokens = {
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
};

export const darkTheme: ThemeTokens = {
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
};

export function resolveTheme(mode: ThemeMode): ThemeTokens {
  return mode === "dark" ? darkTheme : lightTheme;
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
