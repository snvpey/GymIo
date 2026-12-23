import { ThemeTokens, withAlpha } from "@/theme/tokens";

/**
 * GYM-237: colors of a set row of the live session. A validated set is a « done » state, so it
 * takes the positive color (light fill, filled check) instead of the black or white accent,
 * which stays for the main action. The text keeps its usual colors on the light fill.
 */
export function setRowColors(confirmed: boolean, tokens: ThemeTokens) {
  return {
    fill: withAlpha(tokens.positive, 0.18),
    text: tokens.textPrimary,
    secondaryText: tokens.textSecondary,
    box: confirmed ? tokens.surface : tokens.surfaceSecondary,
    placeholder: tokens.textTertiary,
    checkBackground: confirmed ? tokens.positive : tokens.surfaceSecondary,
    checkIcon: confirmed ? tokens.surface : tokens.textTertiary,
  };
}

/** GYM-237: progress bar and « exercise done » check of the live session, in positive too. */
export function sessionDoneColors(tokens: ThemeTokens) {
  return { progress: tokens.positive, doneBadge: tokens.positive, doneIcon: tokens.surface };
}
