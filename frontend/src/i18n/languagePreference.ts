import { secureStorage } from "@/utils/secureStorage";
import i18n from "./index";
import { DEVICE_FALLBACK_LANGUAGE, LANGUAGES, deviceLanguageTags, findLanguage, matchLanguage } from "./languages";

/** GYM-182: the language picked on first launch or in Réglages > Langue, kept on this device. */
const LANGUAGE_STORAGE_KEY = "gymio.language";

export interface LanguageState {
  /** True once the user picked a language (or there is only one to pick). */
  chosen: boolean;
  code: string;
}

/**
 * Reads the saved language and applies it. With no saved choice, the device's language is applied
 * when it is available (English otherwise), and `chosen` stays false so the first-launch picker shows (only when there
 * is more than one language to choose from).
 */
export async function loadLanguagePreference(): Promise<LanguageState> {
  let stored: string | null = null;
  try {
    stored = await secureStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    stored = null;
  }
  const saved = findLanguage(stored);
  const code = saved?.code ?? matchLanguage(deviceLanguageTags()) ?? findLanguage(DEVICE_FALLBACK_LANGUAGE)?.code ?? i18n.language;
  if (code !== i18n.language) await i18n.changeLanguage(code);
  return { chosen: saved != null || LANGUAGES.length < 2, code };
}

/** Applies a language right away (every useTranslation re-renders) and saves it. */
export async function setAppLanguage(code: string): Promise<void> {
  if (!findLanguage(code)) return;
  await i18n.changeLanguage(code);
  try {
    await secureStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  } catch {
    // Not saved: the language still applies for this launch.
  }
}
