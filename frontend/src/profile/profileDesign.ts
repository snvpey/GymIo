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

// The dark "Hero" card (avatar/name/stats, shared by the Confidentialité/Mensurations/Identité
// tabs screen) and Compte's dark option cards use lighter tints than the rest of the app's
// error/success tokens so they stay legible on a near-black background - same idea as
// PROFILE_SUMMARY_CARD_BG's own "#79a9ff" link color already used in MeasurementsTab.
export const PROFILE_POSITIVE_DELTA_ON_DARK = "#5dd39e";
export const PROFILE_SURFACE_ON_DARK = "#2c2c2e";

// Figma's "Analyse musculaire" gauge colors (Performance > Évolution) - the top-ranked muscle
// gets the warm red/orange, the next two get amber. Not tied to light/dark mode since the card
// itself is always the dark PROFILE_SUMMARY_CARD_BG-style surface in both themes.
export const MUSCLE_GAUGE_COLORS = ["#ff6b57", "#f5b84b", "#f5b84b"] as const;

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
