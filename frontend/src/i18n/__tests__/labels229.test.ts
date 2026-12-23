// GYM-229: distinct tab labels in Performance for every language, and counted labels that agree
// with their number ("1 measurement", not "1 measurements").
import i18n from "../index";
import { LANGUAGES } from "../languages";

const PERFORMANCE_TABS = ["tabProgress", "tabMyData", "tabActivity", "tabEvolution"];

describe("Performance tab labels", () => {
  it.each(LANGUAGES.map((l) => [l.code, l] as const))("%s has four distinct tab labels", (_code, language) => {
    const performance = (language.translation as { performance: Record<string, string> }).performance;
    const labels = PERFORMANCE_TABS.map((key) => performance[key]);
    expect(new Set(labels).size).toBe(PERFORMANCE_TABS.length);
  });
});

describe("plural labels", () => {
  afterAll(() => i18n.changeLanguage("fr-FR"));

  it("agrees with the count in French and in English", async () => {
    await i18n.changeLanguage("fr-FR");
    expect(i18n.t("performance.evolutionMeasurementsCountLabel", { count: 1 })).toBe("1 mesure");
    expect(i18n.t("performance.evolutionMeasurementsCountLabel", { count: 3 })).toBe("3 mesures");
    expect(i18n.t("performance.evolutionSessionsCountLabel", { count: 1 })).toBe("Dernière séance");
    expect(i18n.t("exercises.musclesSelectedCount", { count: 2 })).toBe("2 sélectionnés");
    expect(i18n.t("workouts.pickerShowMore", { count: 1 })).toBe("Afficher plus (1 restant)");

    await i18n.changeLanguage("en-GB");
    expect(i18n.t("performance.evolutionMeasurementsCountLabel", { count: 1 })).toBe("1 measurement");
    expect(i18n.t("performance.evolutionMeasurementsCountLabel", { count: 4 })).toBe("4 measurements");
    expect(i18n.t("profile.measurementsChartCaption", { count: 1 })).toBe("Last measurement");
    expect(i18n.t("performance.tabEvolution")).toBe("Trends");
  });
});
