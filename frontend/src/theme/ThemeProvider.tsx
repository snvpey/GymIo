import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { secureStorage } from "@/utils/secureStorage";
import { CustomThemeColors, ThemeMode, ThemeTokens, isLightColor, parseHex, resolveTheme } from "./tokens";

export type ThemePreference = "automatic" | "light" | "dark" | "beginner" | "custom";

const PREFERENCE_STORAGE_KEY = "gymio.theme.preference";
/** GYM-181: the two colors of the custom theme, as JSON. */
const CUSTOM_COLORS_STORAGE_KEY = "gymio.theme.custom";

/** GYM-181: what the custom theme starts from before the user picks anything: the Débutant look. */
export const DEFAULT_CUSTOM_COLORS: CustomThemeColors = { background: "#000000", accent: "#B6FF3B" };

function parseCustomColors(raw: string | null): CustomThemeColors | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CustomThemeColors>;
    if (typeof value.background === "string" && typeof value.accent === "string" && parseHex(value.background) && parseHex(value.accent)) {
      return { background: value.background, accent: value.accent };
    }
  } catch {
    // Unreadable value: fall back to the default colors.
  }
  return null;
}

interface ThemeContextValue {
  tokens: ThemeTokens;
  mode: ThemeMode;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** GYM-181: the colors of the custom theme (kept even while another theme is selected). */
  customColors: CustomThemeColors;
  /** Saves new custom colors and switches to the custom theme. */
  setCustomColors: (colors: CustomThemeColors) => void;
  /**
   * GYM-193: colors tried out on the Home screen before being applied. While set, the whole app
   * is drawn with them, but nothing is saved until applyPreview().
   */
  previewColors: CustomThemeColors | null;
  setPreviewColors: (colors: CustomThemeColors | null) => void;
  /** Saves the colors being previewed as the custom theme and ends the preview. */
  applyPreview: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "automatic" || value === "light" || value === "dark" || value === "beginner" || value === "custom";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("automatic");
  const [customColors, setCustomColorsState] = useState<CustomThemeColors>(DEFAULT_CUSTOM_COLORS);
  const [previewColors, setPreviewColors] = useState<CustomThemeColors | null>(null);

  useEffect(() => {
    secureStorage.getItem(PREFERENCE_STORAGE_KEY).then((stored) => {
      if (isThemePreference(stored)) setPreferenceState(stored);
    });
    secureStorage.getItem(CUSTOM_COLORS_STORAGE_KEY).then((stored) => {
      const parsed = parseCustomColors(stored);
      if (parsed) setCustomColorsState(parsed);
    });
  }, []);

  const setCustomColors = (colors: CustomThemeColors) => {
    setCustomColorsState(colors);
    secureStorage.setItem(CUSTOM_COLORS_STORAGE_KEY, JSON.stringify(colors));
    setPreference("custom");
  };

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    secureStorage.setItem(PREFERENCE_STORAGE_KEY, next);
  };

  const applyPreview = () => {
    if (previewColors) setCustomColors(previewColors);
    setPreviewColors(null);
  };

  // GYM-156: "beginner" is a dark palette, so everything that follows the color scheme sees "dark".
  // GYM-181: a custom theme is light or dark depending on the background picked.
  const mode: ThemeMode = previewColors
    ? isLightColor(previewColors.background)
      ? "light"
      : "dark"
    : preference === "automatic"
      ? systemScheme === "dark"
        ? "dark"
        : "light"
      : preference === "beginner"
        ? "dark"
        : preference === "custom"
          ? isLightColor(customColors.background)
            ? "light"
            : "dark"
          : preference;
  const tokens = useMemo(
    () =>
      previewColors
        ? resolveTheme("custom", previewColors)
        : preference === "custom"
          ? resolveTheme("custom", customColors)
          : resolveTheme(preference === "beginner" ? "beginner" : mode),
    [preference, mode, customColors, previewColors],
  );

  const value = useMemo(
    () => ({ tokens, mode, preference, setPreference, customColors, setCustomColors, previewColors, setPreviewColors, applyPreview }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tokens, mode, preference, customColors, previewColors],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
