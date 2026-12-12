import i18n, { appLocale } from "@/i18n";
import { LANGUAGES } from "@/i18n/languages";
import { formatCalendarDate, formatDecimal } from "../format";

const NNBSP = " ";

describe("formatDecimal", () => {
  it("writes decimals with a comma", () => {
    expect(formatDecimal(78.4)).toBe("78,4");
    expect(formatDecimal(1.234, 2)).toBe("1,23");
  });

  it("keeps integers without decimals", () => {
    expect(formatDecimal(80)).toBe("80");
  });

  it("groups thousands with a narrow no-break space (GYM-138)", () => {
    expect(formatDecimal(250000)).toBe(`250${NNBSP}000`);
    expect(formatDecimal(1864.8)).toBe(`1${NNBSP}864,8`);
    expect(formatDecimal(999)).toBe("999");
  });

  it("keeps the sign of negative values", () => {
    expect(formatDecimal(-1500.5)).toBe(`-1${NNBSP}500,5`);
  });
});

describe("formatCalendarDate", () => {
  it("returns unparseable input unchanged", () => {
    expect(formatCalendarDate("hier")).toBe("hier");
  });
});

describe("format helpers follow the active language (GYM-182)", () => {
  // A language registered for the test only, with German separators.
  const german = { ...LANGUAGES[0], code: "de-AT", nativeName: "Deutsch (Österreich)", thousandsSeparator: ".", decimalSeparator: "," };

  beforeAll(async () => {
    LANGUAGES.push(german);
    i18n.addResourceBundle("de-AT", "translation", LANGUAGES[0].translation);
    await i18n.changeLanguage("de-AT");
  });

  afterAll(async () => {
    LANGUAGES.splice(LANGUAGES.indexOf(german), 1);
    await i18n.changeLanguage("fr-FR");
  });

  it("uses the separators and month names of the active language", () => {
    expect(appLocale()).toBe("de-AT");
    expect(formatDecimal(250000.5)).toBe("250.000,5");
    expect(formatCalendarDate("2005-04-18")).toBe("18. April 2005");
  });
});
