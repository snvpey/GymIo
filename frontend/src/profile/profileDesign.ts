import { ViewStyle } from "react-native";

/**
 * Visual language specific to the Profile section's Figma mockup (fileKey wmNosOg75hjCvFH0mDZJoS,
 * node 82:23) - a warm cream background and a blue accent, which is intentionally different from
 * the rest of the app's monochrome black/white token system (see theme/tokens.ts). Scoped to this
 * one folder rather than touching the shared tokens, which every other screen also reads from.
 */
export const PROFILE_ACCENT = "#1769ff";
export const PROFILE_BACKGROUND_LIGHT = "#f4f1ec";
export const PROFILE_CARD_RADIUS = 16;
export const PROFILE_SUMMARY_CARD_BG = "#1d1d1f";

// RN has no CSS box-shadow - this is the iOS (shadow*) + Android (elevation) translation of the
// Figma card shadow "0px 6px 20px 0px rgba(36,31,24,0.06)".
export const PROFILE_CARD_SHADOW: ViewStyle = {
  shadowColor: "#241f18",
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.06,
  shadowRadius: 20,
  elevation: 3,
};

/** Figma only designed the light appearance - dark mode falls back to the app's own token. */
export function profileScreenBackground(mode: "light" | "dark", darkFallback: string): string {
  return mode === "dark" ? darkFallback : PROFILE_BACKGROUND_LIGHT;
}
