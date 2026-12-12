// GYM-125: initials shown when there is no profile photo.
import i18n from "@/i18n";
import { initialsOf } from "../Avatar";

describe("initialsOf", () => {
  it("uses the first and last name", () => {
    expect(initialsOf("alexis", "hummel", "alex75")).toBe("AH");
  });

  it("works with only one of the two names", () => {
    expect(initialsOf("Alexis", null, "alex75")).toBe("A");
    expect(initialsOf(null, "Hummel")).toBe("H");
  });

  it("falls back on the username", () => {
    expect(initialsOf(null, null, "jean.dupont")).toBe("JD");
    expect(initialsOf(null, null, "alex75")).toBe("AL");
    expect(initialsOf("  ", "", "")).toBe("");
  });

  it("upper-cases in the active language (GYM-185: Turkish dotted i)", async () => {
    await i18n.changeLanguage("tr-TR");
    try {
      expect(initialsOf("ilker", "ışık")).toBe("İI");
    } finally {
      await i18n.changeLanguage("fr-FR");
    }
  });
});
