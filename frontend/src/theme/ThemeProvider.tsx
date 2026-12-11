import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { secureStorage } from "@/utils/secureStorage";
import { ThemeMode, ThemeTokens, resolveTheme } from "./tokens";

export type ThemePreference = "automatic" | "light" | "dark" | "beginner";

const PREFERENCE_STORAGE_KEY = "gymio.theme.preference";

interface ThemeContextValue {
  tokens: ThemeTokens;
  mode: ThemeMode;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "automatic" || value === "light" || value === "dark" || value === "beginner";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("automatic");

  useEffect(() => {
    secureStorage.getItem(PREFERENCE_STORAGE_KEY).then((stored) => {
      if (isThemePreference(stored)) setPreferenceState(stored);
    });
  }, []);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    secureStorage.setItem(PREFERENCE_STORAGE_KEY, next);
  };

  // GYM-156: "beginner" is a dark palette, so everything that follows the color scheme sees "dark".
  const mode: ThemeMode =
    preference === "automatic" ? (systemScheme === "dark" ? "dark" : "light") : preference === "beginner" ? "dark" : preference;
  const tokens = useMemo(() => resolveTheme(preference === "beginner" ? "beginner" : mode), [preference, mode]);

  const value = useMemo(
    () => ({ tokens, mode, preference, setPreference }),
    [tokens, mode, preference],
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
