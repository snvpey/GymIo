// GYM-154: "Quel sexe correspond le mieux à ton corps ?" replaces any notion of gender, and the
// explicit "Je préfère ne pas préciser" falls back on the neutral defaults.
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

import fr from "@/i18n/fr-FR";
import { defaultMeasurementsFor } from "../tabs/MeasurementsTab";

function strings(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") out.push(node);
  else if (node && typeof node === "object") Object.values(node).forEach((v) => strings(v, out));
  return out;
}

describe("sex question", () => {
  it("never talks about gender in the French texts", () => {
    expect(strings(fr).filter((s) => /\bgenre\b/i.test(s))).toEqual([]);
  });

  it("asks about the body with the three answers", () => {
    expect(fr.profile.sex).toBe("Quel sexe correspond le mieux à ton corps ?");
    expect([fr.profile.sexMale, fr.profile.sexFemale, fr.profile.sexNotSpecified]).toEqual([
      "Masculin",
      "Féminin",
      "Je préfère ne pas préciser",
    ]);
  });

  it("uses the neutral defaults when the answer is not specified or missing", () => {
    expect(defaultMeasurementsFor("NOT_SPECIFIED")).toEqual(defaultMeasurementsFor(null));
    expect(defaultMeasurementsFor("MALE")).not.toEqual(defaultMeasurementsFor(null));
    expect(defaultMeasurementsFor("FEMALE")).not.toEqual(defaultMeasurementsFor(null));
  });
});
