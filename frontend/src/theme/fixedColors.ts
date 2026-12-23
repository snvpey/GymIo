/**
 * GYM-189: the colors that do NOT follow the theme, each with the reason why.
 *
 * Every other color of a component comes from the theme tokens (useTheme().tokens), so the light,
 * dark, Débutant and custom themes apply everywhere. A color literal in a .tsx file must be a named
 * constant (see the guard test theme/__tests__/hardcodedColors.test.ts); shared ones live here.
 */

/** Shadows are black in every theme: iOS draws them under the view, whatever its color. */
export const SHADOW_COLOR = "#000000";

/** Black veil behind a modal, a video or over a photo, at the given opacity (0..1). */
export function scrim(opacity: number): string {
  return `rgba(0,0,0,${opacity})`;
}

/** Text and icons drawn over a photo, a video or a scrim: always white, the media is not themed. */
export const ON_MEDIA = "#FFFFFF";
/** Dark floating pill over a photo or a zoomed image (reset button), same in every theme. */
export const MEDIA_OVERLAY = "rgba(17,17,19,0.85)";
/** The exercise GIFs and photos are drawn on white: their frame stays white so they blend in. */
export const MEDIA_BACKDROP = "#FFFFFF";
/** Letterbox around a video. */
export const VIDEO_BACKDROP = "#000000";

/** Text on the red "danger" buttons: the red is a safety convention kept in every theme, so is its white text. */
export const ON_DANGER = "#FFFFFF";
/** Translucent chip on a red "danger" button. */
export const ON_DANGER_CHIP = "rgba(255,255,255,0.18)";

/** Gold of the "best match" badge in exercise search results (a meaning, not a theme color). */
export const TIER_BADGE_COLOR = "#F5B84B";

/** Apple Health pink (brand color of the Health app), for the "Connect Apple Health" particles. */
export const APPLE_HEALTH_PINK = "#FF375F";

/**
 * GYM-239: border gray of the sign-up fields, radios and steps (iOS systemGray): about 3.3:1 on
 * white and 6:1 on black, so one value meets WCAG 1.4.11 in both themes.
 */
export const CONTRAST_GRAY = "#8E8E93";

/** GYM-239: « onMedia » pill buttons drawn over the welcome video: white pill, black text, in every theme. */
export const ON_MEDIA_PILL_BACKGROUND = ON_MEDIA;
export const ON_MEDIA_PILL_TEXT = "#000000";
/** Secondary text over the welcome video. */
export const ON_MEDIA_SECONDARY = "rgba(255,255,255,0.6)";
/** Base color of the gradient scrims drawn under text on a video (opacity given by the gradient stop). */
export const SCRIM_BASE = "#000000";

/** Thumb of a switch that is off: white, like the iOS switch, in every theme. */
export const SWITCH_THUMB_OFF = "#FFFFFF";

/** System banner (offline): a dark translucent strip with white text, readable over any screen. */
export const SYSTEM_BANNER_BACKGROUND = "#3C3C43E6";
export const SYSTEM_BANNER_TEXT = "#FFFFFF";

/**
 * GYM-227: background of the square icon of each card row (Exercises groups, ready-made workouts),
 * one per row in turn, with a white icon on top. Never red or orange: they stay for the muscle
 * states and the destructive actions. Same in every theme, like the achievement colors.
 */
export const ROW_ICON_COLORS = ["#0A84FF", "#5856D6", "#248A3D", "#0E7C86", "#AF52DE", "#8E6E4E"] as const;

export function rowIconColor(index: number): string {
  return ROW_ICON_COLORS[index % ROW_ICON_COLORS.length];
}
