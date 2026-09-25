package com.gymio.session.dto;

/**
 * Current and longest-ever training streaks (Home screen "Série actuelle" / "Personal Best"),
 * both computed from the user's real completed-session history — never fabricated.
 */
public record StreakResponse(int currentStreakDays, int longestStreakDays) {}
