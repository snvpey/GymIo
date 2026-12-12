import { DEFAULT_LANGUAGE, LANGUAGES, findLanguage, matchLanguage } from "../languages";
import fr from "../fr-FR";
import i18n from "../index";
import { formatCalendarDate, formatDecimal } from "@/utils/format";

/** "a.b.c" -> value, for every string leaf. */
function leaves(node: unknown, path = "", out: Record<string, unknown> = {}): Record<string, unknown> {
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) leaves(value, path ? `${path}.${key}` : key, out);
  } else {
    out[path] = node;
  }
  return out;
}

describe("language registry (GYM-182)", () => {
  it("has the reference language first and unique codes", () => {
    expect(LANGUAGES[0].code).toBe(DEFAULT_LANGUAGE);
    expect(new Set(LANGUAGES.map((l) => l.code)).size).toBe(LANGUAGES.length);
  });

  it.each(LANGUAGES.map((l) => [l.code, l] as const))("%s has exactly the keys of fr-FR, none empty", (_code, language) => {
    const reference = Object.keys(leaves(fr)).sort();
    const translated = leaves(language.translation);
    expect(Object.keys(translated).sort()).toEqual(reference);
    const empty = Object.entries(translated).filter(([, value]) => typeof value !== "string" || value.trim() === "");
    expect(empty).toEqual([]);
  });

  it("keeps the same {{placeholders}} as fr-FR in every string", () => {
    const placeholders = (text: unknown) => (String(text).match(/\{\{\s*\w+\s*\}\}/g) ?? []).map((p) => p.replace(/\s/g, "")).sort();
    const reference = leaves(fr);
    for (const language of LANGUAGES) {
      const translated = leaves(language.translation);
      const mismatched = Object.keys(reference).filter(
        (key) => placeholders(reference[key]).join() !== placeholders(translated[key]).join(),
      );
      expect({ code: language.code, mismatched }).toEqual({ code: language.code, mismatched: [] });
    }
  });

  it("matches the device language by exact tag, then by primary language", () => {
    const languages = [
      { ...LANGUAGES[0], code: "fr-FR" },
      { ...LANGUAGES[0], code: "de-DE" },
    ];
    expect(matchLanguage(["de-DE"], languages)).toBe("de-DE");
    expect(matchLanguage(["de-AT"], languages)).toBe("de-DE");
    expect(matchLanguage(["fr_CA"], languages)).toBe("fr-FR");
    expect(matchLanguage(["ja-JP", "de-CH"], languages)).toBe("de-DE");
    expect(matchLanguage(["ja-JP"], languages)).toBeNull();
  });

  it("finds a registered language and ignores unknown or empty codes", () => {
    expect(findLanguage("fr-FR")?.nativeName).toBe("Français");
    expect(findLanguage("xx-XX")).toBeUndefined();
    expect(findLanguage(null)).toBeUndefined();
  });
});

describe("English (GYM-183)", () => {
  it("translates and formats in British English", async () => {
    await i18n.changeLanguage("en-GB");
    try {
      expect(i18n.t("tabs.home")).toBe("Home");
      expect(i18n.t("workouts.metaSets", { count: 1 })).toBe("1 set");
      expect(i18n.t("workouts.metaSets", { count: 3 })).toBe("3 sets");
      expect(formatDecimal(250000.5)).toBe("250,000.5");
      expect(formatCalendarDate("2005-04-18")).toBe("18 April 2005");
    } finally {
      await i18n.changeLanguage("fr-FR");
    }
  });
});

describe("German (GYM-184)", () => {
  it("translates and formats in German", async () => {
    await i18n.changeLanguage("de-DE");
    try {
      expect(i18n.t("tabs.exercises")).toBe("Übungen");
      expect(i18n.t("workouts.metaSets", { count: 1 })).toBe("1 Satz");
      expect(i18n.t("workouts.metaSets", { count: 3 })).toBe("3 Sätze");
      expect(formatDecimal(250000.5)).toBe("250.000,5");
      expect(formatCalendarDate("2005-04-18")).toBe("18. April 2005");
    } finally {
      await i18n.changeLanguage("fr-FR");
    }
  });
});

describe("Turkish (GYM-185)", () => {
  it("translates and formats in Turkish", async () => {
    await i18n.changeLanguage("tr-TR");
    try {
      expect(i18n.t("tabs.exercises")).toBe("Egzersizler");
      expect(i18n.t("workouts.metaSets", { count: 3 })).toBe("3 set");
      expect(formatDecimal(250000.5)).toBe("250.000,5");
      expect(formatCalendarDate("2005-04-18")).toBe("18 Nisan 2005");
    } finally {
      await i18n.changeLanguage("fr-FR");
    }
  });
});

describe("Greek (GYM-186)", () => {
  it("translates and formats in Greek", async () => {
    await i18n.changeLanguage("el-GR");
    try {
      expect(i18n.t("tabs.exercises")).toBe("Ασκήσεις");
      expect(i18n.t("workouts.metaExercises", { count: 1 })).toBe("1 άσκηση");
      expect(i18n.t("workouts.metaExercises", { count: 3 })).toBe("3 ασκήσεις");
      expect(formatDecimal(250000.5)).toBe("250.000,5");
      expect(formatCalendarDate("2005-04-18")).toBe("18 Απριλίου 2005");
    } finally {
      await i18n.changeLanguage("fr-FR");
    }
  });
});

describe("Bulgarian (GYM-187)", () => {
  it("translates and formats in Bulgarian", async () => {
    await i18n.changeLanguage("bg-BG");
    try {
      expect(i18n.t("tabs.exercises")).toBe("Упражнения");
      expect(i18n.t("workouts.metaSets", { count: 1 })).toBe("1 серия");
      expect(i18n.t("workouts.metaSets", { count: 3 })).toBe("3 серии");
      expect(formatDecimal(250000.5)).toBe("250\u00A0000,5");
      expect(formatCalendarDate("2005-04-18")).toBe("18 април 2005 г.");
    } finally {
      await i18n.changeLanguage("fr-FR");
    }
  });

  it("lists every language under its own name, in the order of the picker", () => {
    expect(LANGUAGES.map((l) => l.nativeName)).toEqual(["Français", "English", "Deutsch", "Türkçe", "Ελληνικά", "Български"]);
  });
});
