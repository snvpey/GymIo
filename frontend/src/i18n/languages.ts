import frFR from "./fr-FR";
import en from "./en";
import de from "./de";
import tr from "./tr";
import el from "./el";
import bg from "./bg";

/**
 * GYM-182: the one place where a language is registered. Adding a language (GYM-183 to 187) means
 * adding its translation file and one entry here: the first-launch picker, the "Langue" setting,
 * the number and date formats and the key parity test all read this list.
 */
export interface AppLanguage {
  /** BCP 47 tag, also used for dates (toLocaleDateString) and as the i18next language. */
  code: string;
  /** The language's name written in itself ("Deutsch", "Ελληνικά"), so anyone can find theirs. */
  nativeName: string;
  translation: Record<string, unknown>;
  /** Grouping and decimal separators, applied by hand in formatDecimal (same result on Hermes and in Jest). */
  thousandsSeparator: string;
  decimalSeparator: string;
}

export const LANGUAGES: AppLanguage[] = [
  // Narrow no-break space, the French thousands separator ("250 000").
  { code: "fr-FR", nativeName: "Français", translation: frFR, thousandsSeparator: "\u202F", decimalSeparator: "," },
  // GYM-183: British English for day-month dates and the 24-hour clock, like the rest of Europe.
  { code: "en-GB", nativeName: "English", translation: en, thousandsSeparator: ",", decimalSeparator: "." },
  { code: "de-DE", nativeName: "Deutsch", translation: de, thousandsSeparator: ".", decimalSeparator: "," },
  { code: "tr-TR", nativeName: "Türkçe", translation: tr, thousandsSeparator: ".", decimalSeparator: "," },
  { code: "el-GR", nativeName: "Ελληνικά", translation: el, thousandsSeparator: ".", decimalSeparator: "," },
  // No-break space, the Bulgarian thousands separator ("250 000,5").
  { code: "bg-BG", nativeName: "Български", translation: bg, thousandsSeparator: "\u00A0", decimalSeparator: "," },
];

/** The reference language: every other translation must have exactly its keys. */
export const DEFAULT_LANGUAGE = "fr-FR";

/** GYM-183: preselected on first launch when the device's language is not in the app. */
export const DEVICE_FALLBACK_LANGUAGE = "en-GB";

export function findLanguage(code: string | null | undefined): AppLanguage | undefined {
  return code ? LANGUAGES.find((language) => language.code === code) : undefined;
}

/**
 * First registered language matching one of the device's tags: exact tag first ("de-DE"), then the
 * same primary language ("de-AT" -> "de-DE", "en" -> "en-US"). Null when none matches.
 */
export function matchLanguage(deviceTags: string[], languages: AppLanguage[] = LANGUAGES): string | null {
  for (const tag of deviceTags) {
    const exact = languages.find((language) => language.code.toLowerCase() === tag.toLowerCase());
    if (exact) return exact.code;
    const primary = tag.split(/[-_]/)[0].toLowerCase();
    const sameLanguage = languages.find((language) => language.code.split("-")[0].toLowerCase() === primary);
    if (sameLanguage) return sameLanguage.code;
  }
  return null;
}

/** The device's preferred language tag, read through Intl (no native module needed). */
export function deviceLanguageTags(): string[] {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    return locale ? [locale] : [];
  } catch {
    return [];
  }
}
