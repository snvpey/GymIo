// Hermes (Expo Go) ships without a built-in Intl.PluralRules - without this polyfill,
// i18next logs "environment seems not to be Intl API compatible" on every start and
// silently falls back to a v3-compatibility plural mode. Must be imported before i18next
// is used anywhere.
import "intl-pluralrules";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { DEFAULT_LANGUAGE, LANGUAGES, findLanguage } from "./languages";

// GYM-182: every language of the registry (languages.ts) is loaded; components only reference keys.
// The app starts in the default language, then languagePreference.ts applies the saved choice
// (or the device's language) as soon as it is read.
i18n.use(initReactI18next).init({
  resources: Object.fromEntries(LANGUAGES.map((language) => [language.code, { translation: language.translation }])),
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  interpolation: { escapeValue: false },
});

/** The active language tag, for dates and numbers ("fr-FR", "de-DE"...). */
export function appLocale(): string {
  return findLanguage(i18n.language)?.code ?? DEFAULT_LANGUAGE;
}

export default i18n;
