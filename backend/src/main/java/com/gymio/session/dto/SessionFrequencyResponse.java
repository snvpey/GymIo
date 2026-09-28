package com.gymio.session.dto;

/**
 * Real training-frequency counts for the Performance — Activité screen's rotating stat badge
 * (item 14): how many COMPLETED sessions fall in the current ISO week / calendar month / calendar
 * year, plus a lifetime average per week (total completed sessions ÷ weeks elapsed since the
 * user's first completed session). All computed from the user's actual session history — no
 * fabricated or estimated figures.
 */
public record SessionFrequencyResponse(int thisWeekCount, int thisMonthCount, int thisYearCount, double averagePerWeek) {}
