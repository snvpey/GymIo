// Hermes (Expo Go) ships without a built-in Intl.PluralRules - without this polyfill,
// i18next logs "environment seems not to be Intl API compatible" on every start and
// silently falls back to a v3-compatibility plural mode. Must be imported before i18next
// is used anywhere.
import "intl-pluralrules";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import frFR from "./fr-FR";

// Only fr-FR is registered in V1. Adding en-US later means adding a resource
// file here — no changes to components, which only ever reference keys.
i18n.use(initReactI18next).init({
  resources: {
    "fr-FR": { translation: frFR },
  },
  lng: "fr-FR",
  fallbackLng: "fr-FR",
  interpolation: { escapeValue: false },
});

export default i18n;
