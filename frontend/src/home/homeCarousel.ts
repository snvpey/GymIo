import type { WeekProgress } from "@/performance/progress/weeklyProgress";

export interface WeekSummary {
  sessions: number;
  durationSeconds: number | null;
  volumeKg: number | null;
  /** Sessions compared with last week, null when last week has no data (before the account). */
  sessionsChange: number | null;
}

/**
 * « Résumé de la semaine » of the home carousel (GYM-226): the current week once it has at least
 * one session, otherwise null (the card then invites to start one, never a row of 0).
 */
export function weekSummary(weeks: WeekProgress[] | undefined): WeekSummary | null {
  if (!weeks || weeks.length === 0) return null;
  const current = weeks[weeks.length - 1];
  if (!current.sessions || current.sessions < 1) return null;
  const previous = weeks.length > 1 ? weeks[weeks.length - 2] : null;
  return {
    sessions: current.sessions,
    durationSeconds: current.durationSeconds && current.durationSeconds > 0 ? current.durationSeconds : null,
    volumeKg: current.volumeKg && current.volumeKg > 0 ? current.volumeKg : null,
    sessionsChange: previous && previous.sessions !== null ? current.sessions - previous.sessions : null,
  };
}

/** Sessions of the current week toward the weekly goal, 0 to 1. */
export function goalProgress(done: number, goal: number): number {
  if (goal <= 0) return 0;
  return Math.min(1, Math.max(0, done / goal));
}
