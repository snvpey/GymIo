/** One week of the Progrès screen (GYM-211). Null fields: no data (before the account, or unknown volume). */
export interface WeekProgress {
  /** Monday of the week, "YYYY-MM-DD" (UTC). */
  weekStart: string;
  sessions: number | null;
  durationSeconds: number | null;
  volumeKg: number | null;
}

export interface WeeklyProgress {
  /** Oldest first, the current week last. */
  weeks: WeekProgress[];
  /** Days with at least one completed session, current and previous week. */
  trainingDays: string[];
}

export type ProgressMetric = "sessions" | "duration" | "volume";

export function metricValue(week: WeekProgress, metric: ProgressMetric): number | null {
  if (metric === "sessions") return week.sessions;
  if (metric === "duration") return week.durationSeconds;
  return week.volumeKg;
}

export type Trend = "up" | "down" | null;

/** Weeks compared on each side by the trends. */
export const TREND_WINDOW = 4;

/**
 * Last 4 finished weeks against the 4 before them (the current week is still running). Only weeks
 * with data count; with no data on one side, or no change, there is no trend.
 */
export function trend(weeks: WeekProgress[], metric: ProgressMetric): Trend {
  const finished = weeks.slice(0, -1);
  const recent = finished.slice(-TREND_WINDOW);
  const before = finished.slice(-2 * TREND_WINDOW, -TREND_WINDOW);
  const average = (list: WeekProgress[]) => {
    const values = list.map((week) => metricValue(week, metric)).filter((value): value is number => value !== null);
    return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
  };
  const recentAverage = average(recent);
  const beforeAverage = average(before);
  if (recentAverage === null || beforeAverage === null || recentAverage === beforeAverage) return null;
  return recentAverage > beforeAverage ? "up" : "down";
}

/** Monday of the week of a "YYYY-MM-DD" day. */
export function mondayOf(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** Training log: the 7 days (Monday first) of the previous and the current week, trained or not. */
export function trainingLog(trainingDays: string[], today: string): { previous: boolean[]; current: boolean[] } {
  const trained = new Set(trainingDays);
  const currentMonday = mondayOf(today);
  const previousMonday = addDays(currentMonday, -7);
  const week = (monday: string) => Array.from({ length: 7 }, (_, index) => trained.has(addDays(monday, index)));
  return { previous: week(previousMonday), current: week(currentMonday) };
}

/** Share of the weekly goal reached, 0 to 1. */
export function goalRatio(sessions: number | null, goal: number | null): number | null {
  if (goal === null || goal <= 0 || sessions === null) return null;
  return Math.min(1, Math.max(0, sessions / goal));
}

/** Bar heights (0 to 1) of the 12-week chart; null for a week without data. */
export function barHeights(weeks: WeekProgress[], metric: ProgressMetric): (number | null)[] {
  const values = weeks.map((week) => metricValue(week, metric));
  const max = Math.max(0, ...values.filter((value): value is number => value !== null));
  return values.map((value) => (value === null ? null : max === 0 ? 0 : value / max));
}
