// KAN-62: calories are always an estimation computed by the backend. Displayed rounded to the
// kcal, with "≈" and the word "estimation" (see i18n keys), never as a precise measurement.

/** Rounded kcal for display, or null when the backend could not estimate anything. */
export function formatEstimatedCalories(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  return String(Math.round(value));
}

/** Inclusive yyyy-MM-dd bounds of a calendar month (month is 1-12). */
export function monthBounds(year: number, month: number): { from: string; to: string } {
  const pad = (n: number) => String(n).padStart(2, "0");
  const lastDay = new Date(year, month, 0).getDate();
  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDay)}` };
}
