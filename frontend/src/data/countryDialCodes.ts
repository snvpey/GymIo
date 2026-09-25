/** Country + phone dial-code list for the Register phone-number step. Kept small and hardcoded
 * (no extra package) rather than exhaustive - it covers the markets Gymio is likely used in. */
export type CountryDialCode = {
  iso2: string;
  name: string;
  dial: string;
  /** Emoji flag, derived from the ISO 3166-1 alpha-2 code (regional indicator symbols) rather
   * than hand-typed for each entry - one formula instead of 19+ chances to paste the wrong flag. */
  flag: string;
};

function flagEmoji(iso2: string): string {
  return iso2
    .toUpperCase()
    .split("")
    .map((letter) => String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65))
    .join("");
}

const RAW_COUNTRY_DIAL_CODES: Omit<CountryDialCode, "flag">[] = [
  { iso2: "FR", name: "France", dial: "+33" },
  { iso2: "BE", name: "Belgique", dial: "+32" },
  { iso2: "CH", name: "Suisse", dial: "+41" },
  { iso2: "CA", name: "Canada", dial: "+1" },
  { iso2: "LU", name: "Luxembourg", dial: "+352" },
  { iso2: "MC", name: "Monaco", dial: "+377" },
  { iso2: "GB", name: "Royaume-Uni", dial: "+44" },
  { iso2: "IE", name: "Irlande", dial: "+353" },
  { iso2: "DE", name: "Allemagne", dial: "+49" },
  { iso2: "ES", name: "Espagne", dial: "+34" },
  { iso2: "IT", name: "Italie", dial: "+39" },
  { iso2: "PT", name: "Portugal", dial: "+351" },
  { iso2: "NL", name: "Pays-Bas", dial: "+31" },
  { iso2: "US", name: "États-Unis", dial: "+1" },
  { iso2: "MA", name: "Maroc", dial: "+212" },
  { iso2: "DZ", name: "Algérie", dial: "+213" },
  { iso2: "TN", name: "Tunisie", dial: "+216" },
  { iso2: "SN", name: "Sénégal", dial: "+221" },
  { iso2: "CI", name: "Côte d’Ivoire", dial: "+225" },
];

export const COUNTRY_DIAL_CODES: CountryDialCode[] = RAW_COUNTRY_DIAL_CODES.map((c) => ({
  ...c,
  flag: flagEmoji(c.iso2),
}));

export const DEFAULT_COUNTRY_DIAL_CODE = COUNTRY_DIAL_CODES[0];
