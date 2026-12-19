jest.mock("@/utils/secureStorage", () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
      removeItem: jest.fn(async (key: string) => {
        store.delete(key);
      }),
    },
  };
});

import i18n from "../index";
import { LANGUAGES } from "../languages";
import { loadLanguagePreference, setAppLanguage } from "../languagePreference";
import { secureStorage } from "@/utils/secureStorage";

describe("language preference (GYM-182)", () => {
  it("asks for a choice on first launch only when there is more than one language", async () => {
    const state = await loadLanguagePreference();
    expect(state.chosen).toBe(LANGUAGES.length < 2);
    expect(LANGUAGES.map((l) => l.code)).toContain(state.code);
  });

  it("saves a picked language and ignores unknown codes", async () => {
    await setAppLanguage("xx-XX");
    expect(secureStorage.setItem).not.toHaveBeenCalled();
    await setAppLanguage("fr-FR");
    expect(secureStorage.setItem).toHaveBeenCalledWith("gymio.language", "fr-FR");
    expect(i18n.language).toBe("fr-FR");
    await expect(loadLanguagePreference()).resolves.toEqual({ chosen: true, code: "fr-FR" });
  });
});
