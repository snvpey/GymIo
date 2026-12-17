import { appLocale } from "../index";

/**
 * GYM-191: instructions of the catalog exercises in the app's language, like the names (see
 * catalogNames.ts). The backend sends them in French; the app swaps them by exercise code at
 * display time. A language or an exercise without a translation keeps the French text from the
 * backend, never an empty one. User-created exercises keep the text their author wrote.
 *
 * Each file is large (about 700 kB), so only the active language is loaded, on first use.
 * German, Greek and Bulgarian have no file yet: they show the French text.
 */
const LOADERS: Record<string, () => Record<string, string>> = {
  "en-GB": () => require("./en").default,
  "tr-TR": () => require("./tr").default,
};

const loaded: Record<string, Record<string, string>> = {};

function instructionsFor(language: string): Record<string, string> {
  if (!loaded[language]) loaded[language] = LOADERS[language]?.() ?? {};
  return loaded[language];
}

/** Instructions to display for an exercise: its translation when there is one, else the backend text. */
export function exerciseInstructionsText(
  code: string | null | undefined,
  backendText: string | null,
  language: string = appLocale(),
): string | null {
  if (!code) return backendText;
  return instructionsFor(language)[code] ?? backendText;
}
