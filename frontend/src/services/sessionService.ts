import { resolveOptionalMediaUrl } from "./mediaService";
import type { WeeklyProgress } from "@/performance/progress/weeklyProgress";
import { apiClient } from "./apiClient";

export type SessionStatus = "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

// KAN-49: equipment used for a set (backend enum com.gymio.common.enums.Equipment). Optional,
// not used by any calculation yet.
export type Equipment = "BARBELL" | "DUMBBELL" | "MACHINE" | "BODYWEIGHT" | "ADDED_WEIGHT" | "CABLE" | "KETTLEBELL" | "BAND" | "OTHER";

export interface SetEntry {
  id: string;
  orderIndex: number;
  performedAt: string;
  repetitions: number | null;
  durationSeconds: number | null;
  externalLoadKg: number | null;
  bodyWeightAtSetKg: number | null;
  estimatedTotalLoadKg: number | null;
  notes: string | null;
  equipment: Equipment | null;
  equipmentCount: number | null;
  // KAN-62: estimation computed by the backend, null when not estimable (never a measurement).
  // Optional because sets added optimistically by the offline queue don't have it yet.
  estimatedCalories?: number | null;
}

export interface CreateSetInput {
  repetitions?: number | null;
  durationSeconds?: number | null;
  externalLoadKg?: number | null;
  notes?: string | null;
  // KAN-60: only read by the backend on creation. Set once by the offline queue when the set is
  // logged, then resent unchanged on every sync attempt - clientRequestId makes a replay return
  // the already-created set instead of a duplicate, performedAt keeps the real time of the set.
  clientRequestId?: string | null;
  performedAt?: string | null;
  // KAN-49: equipmentCount is refused by the backend without equipment.
  equipment?: Equipment | null;
  equipmentCount?: number | null;
}

export interface SessionExercise {
  sessionExerciseId: string;
  exerciseId: string;
  exerciseCode: string;
  exerciseName: string;
  orderIndex: number;
  plannedRestSeconds: number | null;
  sets: SetEntry[];
  estimatedCalories?: number | null;
}

export interface SessionSummary {
  id: string;
  workoutId: string;
  workoutName: string;
  status: SessionStatus;
  startedAt: string;
  endedAt: string | null;
}

export interface SessionDetail extends SessionSummary {
  exercises: SessionExercise[];
  estimatedCalories?: number | null;
  /** GYM-208: photo taken at the end of the session, null without one. */
  photoUrl?: string | null;
  /** GYM-215: Fonte earned, only in the answer of the end of a session (0 at the daily cap). */
  fonteEarned?: number | null;
}

// KAN-62: estimated calories over a period (inclusive yyyy-MM-dd bounds, UTC days).
export interface CalorieStatistics {
  from: string;
  to: string;
  sessionsCount: number;
  estimatedCalories: number | null;
  days: { date: string; estimatedCalories: number }[];
}

interface Page<T> {
  content: T[];
  totalElements: number;
}

export interface CalendarSummary {
  sessionsCount: number;
  totalDurationMinutes: number;
  activeWeeksCount: number;
}

export interface Streak {
  currentStreakDays: number;
  longestStreakDays: number;
}

export interface SessionFrequency {
  thisWeekCount: number;
  thisMonthCount: number;
  thisYearCount: number;
  averagePerWeek: number;
}

export const sessionService = {
  start: (workoutId: string) => apiClient.post<SessionDetail>("/workout-sessions", { workoutId }),
  // 204 (no current session) surfaces as `undefined` here rather than throwing, so callers can
  // do `const current = await sessionService.getCurrent(); if (current) { ... }` directly.
  getCurrent: () => apiClient.get<SessionDetail | undefined>("/workout-sessions/current"),
  list: () => apiClient.get<Page<SessionSummary>>("/workout-sessions"),
  // size=1 - we only need the pagination metadata's totalElements (lifetime session count for the
  // profile stats), not the actual page content, so this avoids fetching (and eventually
  // truncating at the backend's @PageableDefault(size = 20), like exerciseService.search() used
  // to before it was fixed) a list we would just discard.
  getLifetimeSessionsCount: () =>
    apiClient.get<Page<SessionSummary>>("/workout-sessions?size=1").then((page) => page.totalElements),
  getDetail: (id: string) => apiClient.get<SessionDetail>(`/workout-sessions/${id}`),
  complete: (id: string) => apiClient.put<SessionDetail>(`/workout-sessions/${id}/complete`, {}),
  // GYM-208: photo of a finished session (URL from mediaService.upload), null removes it.
  setPhoto: (id: string, photoUrl: string | null) =>
    apiClient
      .put<{ sessionId: string; photoUrl: string | null }>(`/workout-sessions/${id}/photo`, { photoUrl })
      .then((result) => ({ ...result, photoUrl: resolveOptionalMediaUrl(result.photoUrl) })),
  cancel: (id: string) => apiClient.put<SessionDetail>(`/workout-sessions/${id}/cancel`, {}),
  remove: (id: string) => apiClient.delete<void>(`/workout-sessions/${id}`),
  // "exclure des statistiques" from a day-detail card (item 15) - keeps the session and its
  // sets in the database, just marks it CANCELLED so every COMPLETED-only aggregate (calendar,
  // frequency, streaks, monthly summary) stops counting it. Distinct from `cancel`, which is
  // only for abandoning a still-IN_PROGRESS session.
  excludeFromStats: (id: string) => apiClient.put<SessionDetail>(`/workout-sessions/${id}/exclude`, {}),
  addExercise: (sessionId: string, exerciseId: string, plannedRestSeconds?: number | null) =>
    apiClient.post<SessionDetail>(`/workout-sessions/${sessionId}/session-exercises`, {
      exerciseId,
      plannedRestSeconds: plannedRestSeconds ?? null,
    }),
  removeExercise: (sessionId: string, sessionExerciseId: string) =>
    apiClient.delete<SessionDetail>(`/workout-sessions/${sessionId}/session-exercises/${sessionExerciseId}`),
  createSet: (sessionId: string, sessionExerciseId: string, input: CreateSetInput) =>
    apiClient.post<SetEntry>(`/workout-sessions/${sessionId}/session-exercises/${sessionExerciseId}/sets`, input),
  updateSet: (setId: string, input: CreateSetInput) => apiClient.put<SetEntry>(`/sets/${setId}`, input),
  deleteSet: (setId: string) => apiClient.delete<void>(`/sets/${setId}`),
  getCalendar: (year: number, month: number) =>
    apiClient.get<string[]>(`/workout-sessions/calendar?year=${year}&month=${month}`),
  getCalorieStatistics: (from: string, to: string) =>
    apiClient.get<CalorieStatistics>(`/statistics/calories?from=${from}&to=${to}`),
  getCalendarSummary: (year: number, month: number) =>
    apiClient.get<CalendarSummary>(`/workout-sessions/calendar/summary?year=${year}&month=${month}`),
  // Powers the Performance — Activité calendar's day-tap detail (item 12/13): the workout(s)
  // completed on one specific day, as a plain list (no pagination needed — a day has at most a
  // handful of sessions).
  getSessionsForDay: (dateKey: string) =>
    apiClient.get<SessionSummary[]>(`/workout-sessions/calendar/day?date=${dateKey}`),
  getFrequency: () => apiClient.get<SessionFrequency>("/workout-sessions/frequency"),
  /** GYM-211: the last weeks for the Progrès screen, oldest first. */
  getWeeklyProgress: (weeks = 12) => apiClient.get<WeeklyProgress>(`/workout-sessions/weekly-progress?weeks=${weeks}`),
  getStreak: () => apiClient.get<Streak>("/workout-sessions/streak"),
};
