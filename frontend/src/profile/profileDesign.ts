import { ViewStyle } from "react-native";
import { spacing } from "@/theme/tokens";

/**
 * Visual language specific to the Profile section's Figma mockup (fileKey wmNosOg75hjCvFH0mDZJoS,
 * node 82:23): a warm cream background in light mode and the dark Hero card. The mockup's blue
 * accent was dropped: PRODUCT.md keeps the app grayscale (no Apple blue), so selected states use
 * the shared tokens.accent like every other screen.
 */
export const PROFILE_BACKGROUND_LIGHT = "#f4f1ec";
export const PROFILE_CARD_RADIUS = 20; // GYM-137: same as radius.lg (cards)

// Spacing rules for every profile screen (GYM-124), all taken from the shared spacing scale
// (4 / 8 / 12 / 16 / 24 / 32): text never sits closer than 16 to a card or screen edge, rows breathe
// the same in every card, and a label always sits 4 above its value.
export const PROFILE_CARD_PADDING = spacing.lg;
export const PROFILE_ROW_PADDING_VERTICAL = spacing.md;
export const PROFILE_LABEL_GAP = spacing.xs;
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

/**
 * GYM-136: one neutral background for the whole app, Profil included - the warm cream of the
 * Figma mockup made the Profile tab feel like another app. Kept as a function so the call sites
 * stay unchanged; `mode` no longer matters.
 */
export function profileScreenBackground(_mode: "light" | "dark", appBackground: string): string {
  return appBackground;
}
