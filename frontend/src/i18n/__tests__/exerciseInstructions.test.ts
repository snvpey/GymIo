// GYM-191: the instructions of a catalog exercise follow the app's language, with the French text
// from the backend whenever there is no translation, never an empty text.
import en from "../exerciseInstructions/en";
import tr from "../exerciseInstructions/tr";
import { exerciseInstructionsText } from "../exerciseInstructions";

const CODE = "OG_0001_3_4_SIT_UP";
const FRENCH = "Allonge-toi sur le dos, les genoux fléchis.";

describe("exercise instructions", () => {
  it("covers every imported exercise in English and Turkish, with no empty text", () => {
    for (const file of [en, tr]) {
      expect(Object.keys(file)).toHaveLength(1324);
      expect(Object.values(file).filter((text) => text.trim() === "")).toEqual([]);
    }
  });

  it("uses the translation of the active language", () => {
    expect(exerciseInstructionsText(CODE, FRENCH, "en-GB")).toBe(en[CODE]);
    expect(exerciseInstructionsText(CODE, FRENCH, "tr-TR")).toBe(tr[CODE]);
  });

  it("falls back on the French text from the backend", () => {
    // French itself, a language without a file yet, an exercise without a translation.
    expect(exerciseInstructionsText(CODE, FRENCH, "fr-FR")).toBe(FRENCH);
    expect(exerciseInstructionsText(CODE, FRENCH, "de-DE")).toBe(FRENCH);
    expect(exerciseInstructionsText("BENCH_PRESS", FRENCH, "en-GB")).toBe(FRENCH);
    expect(exerciseInstructionsText(null, FRENCH, "en-GB")).toBe(FRENCH);
  });
});
