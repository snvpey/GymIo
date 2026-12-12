/**
 * Number and date display helpers, in the active language (GYM-182). Several screens used to print
 * raw JS values ("78.4 kg", "2005-04-18") next to ones already formatted, so the same value read
 * differently from one screen to the next: everything goes through here instead.
 */
import { appLocale } from "@/i18n";
import { DEFAULT_LANGUAGE, findLanguage } from "@/i18n/languages";

function separators(): { thousands: string; decimal: string } {
  const language = findLanguage(appLocale()) ?? findLanguage(DEFAULT_LANGUAGE)!;
  return { thousands: language.thousandsSeparator, decimal: language.decimalSeparator };
}

/**
 * In French: 78.4 -> "78,4", 80 -> "80", 250000 -> "250 000", 1864.8 -> "1 864,8". Integers keep
 * no decimals; others get `digits` (default 1). Thousands are grouped by hand rather than with
 * Intl, so the result is the same on Hermes, in Jest and on the web.
 */
export function formatDecimal(value: number, digits = 1): string {
  const { thousands, decimal } = separators();
  const negative = value < 0;
  const raw = Number.isInteger(value) ? String(Math.abs(value)) : Math.abs(value).toFixed(digits);
  const [intPart, decPart] = raw.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  const body = decPart != null ? `${grouped}${decimal}${decPart}` : grouped;
  return negative ? `-${body}` : body;
}

/** A date in the active language, e.g. formatDate(d, { day: "numeric", month: "long" }) -> "18 avril". */
export function formatDate(date: Date | string, options: Intl.DateTimeFormatOptions): string {
  return new Date(date).toLocaleDateString(appLocale(), options);
}

/** A time of day in the active language, e.g. "08:30". */
export function formatTime(date: Date | string, options: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" }): string {
  return new Date(date).toLocaleTimeString(appLocale(), options);
}

/** "2005-04-18" (a calendar date, no time zone) -> "18 avril 2005". Unparseable input is returned as is. */
export function formatCalendarDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const [, y, m, d] = match;
  // Built from its parts at noon local time so no time zone can shift it to the previous day.
  const date = new Date(Number(y), Number(m) - 1, Number(d), 12);
  return formatDate(date, { day: "numeric", month: "long", year: "numeric" });
}
