import i18n, { appLocale } from "./index";
import { DEFAULT_LANGUAGE } from "./languages";
import en from "./exerciseNames/en";
import de from "./exerciseNames/de";
import tr from "./exerciseNames/tr";
import el from "./exerciseNames/el";
import bg from "./exerciseNames/bg";

/**
 * GYM-188: names of the catalog data (exercises and muscles) in the app's language.
 *
 * The backend sends these names in French. Every API object that carries a name also carries its
 * code, so the app translates by code at display time: changing the language takes effect at once,
 * without refetching or invalidating cached queries. When a translation is missing the French
 * name from the backend is shown, never the raw code. User-created exercises have no entry and
 * keep the name their author gave them.
 */
const EXERCISE_NAMES: Record<string, Record<string, string>> = {
  "en-GB": en,
  "de-DE": de,
  "tr-TR": tr,
  "el-GR": el,
  "bg-BG": bg,
};

/** Exercise names of the active language, keyed by code (empty in French: the backend names are used). */
export function exerciseNamesForLanguage(language: string = appLocale()): Record<string, string> {
  return EXERCISE_NAMES[language] ?? {};
}

/** Name to display for a catalog exercise: its translation when there is one, else the backend name. */
export function exerciseDisplayName(code: string | null | undefined, name: string): string {
  if (!code) return name;
  return exerciseNamesForLanguage()[code] ?? name;
}

/**
 * Name to display for a muscle. In French the backend name wins (it is the reference); in another
 * language the muscleNames.<code> key of the translation file. Unknown codes keep the backend name.
 */
export function muscleDisplayName(code: string, name?: string | null): string {
  const key = `muscleNames.${code}`;
  if ((appLocale() !== DEFAULT_LANGUAGE || !name) && i18n.exists(key)) return i18n.t(key);
  return name ?? code;
}
