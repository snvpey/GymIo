package com.gymio.social.dto;

import java.time.LocalDate;

/**
 * One week of the Évolution tab of a profile (GYM-210): completed sessions and their total
 * duration. Both are null for a week before the account existed (no data, not 0). No volume, no
 * weight: only regularity is shown to others.
 */
public record PublicWeekResponse(LocalDate weekStart, Integer sessions, Long durationSeconds) {}
