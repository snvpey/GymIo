package com.gymio.session.dto;

/**
 * Aggregate stats for one calendar month's completed sessions ("Ce mois-ci" on the Performance —
 * Activité screen) — sessions count, total time trained, and how many distinct ISO weeks had at
 * least one session.
 */
public record CalendarSummaryResponse(int sessionsCount, long totalDurationMinutes, int activeWeeksCount) {}
