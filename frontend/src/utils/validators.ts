/** Loose but practical email format check ("something@something.tld") - not full RFC 5322.
 * Real uniqueness/deliverability is still checked server-side; this is just fast local feedback
 * while the user types, instead of only finding out the format was wrong at final submit. */
export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** True when `iso` (YYYY-MM-DD) is both a real calendar date (rejects e.g. "2024-02-30", which
 * DateInput's digit-counting alone can't catch) and not in the future. */
export function isValidPastDate(iso: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  const isRealCalendarDate = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  if (!isRealCalendarDate) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date.getTime() < today.getTime();
}
