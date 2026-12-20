import fr from "@/i18n/fr-FR";
import { MAIN_TABS, mainTabIcon } from "../mainTabs";
import { sectionForIntent, workoutsSectionOptions } from "@/workouts/workoutsSections";

const lookup = (key: string): unknown => key.split(".").reduce<any>((node, part) => node?.[part], fr);
const t = ((key: string, options?: { count?: number }) => {
  const text = String(lookup(key) ?? key);
  return options?.count !== undefined ? text.replace("{{count}}", String(options.count)) : text;
}) as any;

describe("tab bar (GYM-205)", () => {
  it("no longer has an Exercises tab", () => {
    expect(MAIN_TABS.map((tab) => tab.name)).not.toContain("Exercises");
  });

  it("gives every tab a translated name and both icons", () => {
    for (const tab of MAIN_TABS) {
      expect(typeof lookup(tab.titleKey)).toBe("string");
      expect(mainTabIcon(tab.name, true)).toBe(tab.icon);
      expect(mainTabIcon(tab.name, false)).toBe(tab.iconOutline);
    }
    expect(mainTabIcon("Exercises", true)).toBeUndefined();
  });
});

describe("Réglages tab (GYM-213)", () => {
  it("replaces the former Profil tab, with the gear icon", () => {
    expect(MAIN_TABS.map((tab) => tab.name)).toContain("Settings");
    const settings = MAIN_TABS.find((tab) => tab.name === "Settings");
    expect(settings?.icon).toBe("settings");
    expect(lookup(settings?.titleKey ?? "")).toBe("Réglages");
  });

  it("points the privacy texts to Réglages", () => {
    expect(fr.privacy.bodyDataConsentRevocable).toContain("Réglages > Confidentialité");
    expect(JSON.stringify(fr)).not.toContain("Profil > ");
  });
});

describe("Workouts sections (GYM-205)", () => {
  it("shows Mes workouts, Tout prêts and Exercices, in that order", () => {
    expect(workoutsSectionOptions(t, undefined)).toEqual([
      { value: "mine", label: "Mes workouts" },
      { value: "examples", label: "Tout prêts" },
      { value: "exercises", label: "Exercices" },
    ]);
  });

  it("adds the workout count only when there is at least one workout", () => {
    expect(workoutsSectionOptions(t, 0)[0].label).toBe("Mes workouts");
    expect(workoutsSectionOptions(t, 3)[0].label).toBe("Mes workouts · 3");
  });

  it("opens the right section from a link", () => {
    expect(sectionForIntent("exercises")).toBe("exercises");
    expect(sectionForIntent("examples")).toBe("examples");
    expect(sectionForIntent("create")).toBeNull();
    expect(sectionForIntent("builder")).toBeNull();
  });
});

describe("Profil tab (GYM-214)", () => {
  it("gives the bar Accueil, Workouts, Performance, Profil, Réglages", () => {
    expect(MAIN_TABS.map((tab) => lookup(tab.titleKey))).toEqual(["Accueil", "Workouts", "Stats", "Profil", "Réglages"]);
    expect(MAIN_TABS.find((tab) => tab.name === "Profile")?.icon).toBe("person");
  });
});
