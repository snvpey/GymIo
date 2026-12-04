/**
 * French number and date display helpers. The app is fr-FR only for now (PRODUCT.md), and several
 * screens printed raw JS values ("78.4 kg", "2005-04-18") next to ones already formatted the
 * French way ("78,4 kg"), so the same value read differently from one screen to the next.
 */

/** 78.4 -> "78,4", 80 -> "80". Integers keep no decimals; others get `digits` (default 1). */
export function formatDecimal(value: number, digits = 1): string {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(digits).replace(".", ",");
}

/** "2005-04-18" (a calendar date, no time zone) -> "18 avril 2005". Unparseable input is returned as is. */
export function formatCalendarDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const [, y, m, d] = match;
  // Built from its parts at noon local time so no time zone can shift it to the previous day.
  const date = new Date(Number(y), Number(m) - 1, Number(d), 12);
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
