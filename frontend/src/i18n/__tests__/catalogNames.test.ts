// GYM-188: catalog names (exercises, muscles) in the app's language, with the French name as fallback.
jest.mock("@/services/apiClient", () => ({
  apiClient: { get: jest.fn(), put: jest.fn(), post: jest.fn(), uploadFile: jest.fn() },
}));

import i18n from "../index";
import { LANGUAGES, DEFAULT_LANGUAGE } from "../languages";
import { exerciseDisplayName, exerciseNamesForLanguage, muscleDisplayName } from "../catalogNames";
import en from "../exerciseNames/en";
import { ExerciseSummary } from "@/services/exerciseService";
import { exerciseCodesMatchingTranslatedName, exerciseNameMatches, resolveMuscleCodes } from "@/exercises/exerciseSearch";
import { Muscle } from "@/services/muscleService";
import { NO_EQUIPMENT_EXERCISE_CODES } from "@/exercises/noEquipment";
import { WORKOUT_EXAMPLES } from "@/workouts/workoutExamples";

const BENCH = "OG_0025_BARBELL_BENCH_PRESS";
// Imported exercise outside the most used ones (translated in every language since GYM-190).
const RARE = "OG_0003_AIR_BIKE";
// Catalog code the app does not know yet (exercise added on the backend after this build).
const UNKNOWN = "OG_9999_NEW_EXERCISE";

function exercise(code: string, name: string): ExerciseSummary {
  return {
    id: code,
    code,
    name,
    systemExercise: true,
    movementType: null,
    measurementProfiles: [],
    muscles: [],
    photoUrl: null,
    videoUrl: null,
    mediaAttribution: null,
  };
}

function muscle(code: string, name: string, parentCode: string | null = "UPPER_BODY"): Muscle {
  return { code, name, parentCode, frontPositionX: null, frontPositionY: null, backPositionX: null, backPositionY: null };
}

afterEach(async () => {
  await i18n.changeLanguage(DEFAULT_LANGUAGE);
});

describe("catalog names (GYM-188)", () => {
  it("keeps the backend name in French", () => {
    expect(exerciseDisplayName(BENCH, "Développé couché à la barre")).toBe("Développé couché à la barre");
    expect(muscleDisplayName("CHEST", "Pectoraux")).toBe("Pectoraux");
  });

  it("translates by code in the other languages", async () => {
    await i18n.changeLanguage("de-DE");
    expect(exerciseDisplayName(BENCH, "Développé couché à la barre")).toBe("Bankdrücken mit der Langhantel");
    expect(muscleDisplayName("CHEST", "Pectoraux")).toBe("Brust");
    await i18n.changeLanguage("en-GB");
    expect(exerciseDisplayName(RARE, "Vélo aérien")).toBe("Air bike");
    expect(muscleDisplayName("HAMSTRINGS", "Ischio-jambiers")).toBe("Hamstrings");
  });

  it("falls back to the French name, never to the code", async () => {
    await i18n.changeLanguage("bg-BG");
    expect(exerciseDisplayName(UNKNOWN, "Nouvel exercice")).toBe("Nouvel exercice");
    // User-created exercise (not in the catalog) and an exercise without code.
    expect(exerciseDisplayName("USER_MY_CURL", "Mon curl")).toBe("Mon curl");
    expect(exerciseDisplayName(null, "Mon curl")).toBe("Mon curl");
    // Unknown muscle code: the backend name.
    expect(muscleDisplayName("NEW_MUSCLE", "Nouveau muscle")).toBe("Nouveau muscle");
  });

  it("translates every muscle in every language", () => {
    const codes = Object.keys((LANGUAGES[0].translation as { muscleNames: Record<string, string> }).muscleNames);
    expect(codes.length).toBeGreaterThanOrEqual(19);
    for (const language of LANGUAGES) {
      const names = (language.translation as { muscleNames: Record<string, string> }).muscleNames;
      expect(Object.keys(names).sort()).toEqual([...codes].sort());
    }
  });

  it("only translates real catalog codes, with no empty name", () => {
    const catalog = new Set(Object.keys(en));
    expect(catalog.size).toBeGreaterThan(1300);
    for (const language of LANGUAGES) {
      const names = exerciseNamesForLanguage(language.code);
      const unknown = Object.keys(names).filter((code) => !catalog.has(code));
      const empty = Object.entries(names).filter(([, name]) => name.trim() === "");
      expect({ language: language.code, unknown, empty }).toEqual({ language: language.code, unknown: [], empty: [] });
    }
    expect(exerciseNamesForLanguage(DEFAULT_LANGUAGE)).toEqual({});
  });

  it("translates every catalog exercise in every language (GYM-190)", async () => {
    const catalog = Object.keys(en);
    for (const language of LANGUAGES.filter((l) => l.code !== DEFAULT_LANGUAGE)) {
      const names = exerciseNamesForLanguage(language.code);
      const missing = catalog.filter((code) => !names[code]);
      expect({ language: language.code, missing }).toEqual({ language: language.code, missing: [] });
    }
    await i18n.changeLanguage("bg-BG");
    expect(exerciseDisplayName(RARE, "Vélo aérien")).not.toBe("Vélo aérien");
  });

  it("translates the ready-made workouts and the no-equipment list in every language", () => {
    const used = new Set([...WORKOUT_EXAMPLES.flatMap((example) => example.exercises.map((e) => e.code)), ...NO_EQUIPMENT_EXERCISE_CODES]);
    for (const language of LANGUAGES.filter((l) => l.code !== DEFAULT_LANGUAGE)) {
      const names = exerciseNamesForLanguage(language.code);
      const missing = [...used].filter((code) => !names[code]);
      expect({ language: language.code, missing }).toEqual({ language: language.code, missing: [] });
    }
  });
});

describe("search with translated names (GYM-188)", () => {
  it("finds catalog codes by their translated name, accents and case ignored", () => {
    expect(exerciseCodesMatchingTranslatedName("kreuzheben", "de-DE")).toContain("OG_0032_BARBELL_DEADLIFT");
    expect(exerciseCodesMatchingTranslatedName("ΠΙΕΣΕΙΣ ΠΑΓΚΟΥ", "el-GR")).toContain(BENCH);
    expect(exerciseCodesMatchingTranslatedName("sinav", "tr-TR")).toContain("OG_0662_PUSH_UP");
    expect(exerciseCodesMatchingTranslatedName("", "de-DE")).toEqual([]);
    expect(exerciseCodesMatchingTranslatedName("squat", DEFAULT_LANGUAGE)).toEqual([]);
    expect(exerciseCodesMatchingTranslatedName("squat", "en-GB", 5)).toHaveLength(5);
  });

  it("matches an exercise by its translated or its French name", async () => {
    await i18n.changeLanguage("de-DE");
    const bench = exercise(BENCH, "Développé couché à la barre");
    expect(exerciseNameMatches(bench, "bankdrücken")).toBe(true);
    expect(exerciseNameMatches(bench, "développé")).toBe(true);
    expect(exerciseNameMatches(bench, "kniebeuge")).toBe(false);
  });

  it("resolves a typed muscle name in the app's language", async () => {
    const muscles = [muscle("UPPER_BODY", "Haut du corps", null), muscle("CHEST", "Pectoraux"), muscle("BACK", "Dos")];
    await i18n.changeLanguage("en-GB");
    expect(resolveMuscleCodes(muscles, "chest")).toEqual(["CHEST"]);
    expect(resolveMuscleCodes(muscles, "upper body").sort()).toEqual(["BACK", "CHEST"]);
    expect(resolveMuscleCodes(muscles, "pectoraux")).toEqual(["CHEST"]);
  });
});
