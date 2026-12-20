package com.gymio.session.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * One week (Monday to Sunday, UTC) of the Progrès screen (GYM-211). Every field is null for a week
 * before the account existed: no data, not 0 sessions. {@code volumeKg} is null when the week has
 * sessions but no set with an external load (unknown, not 0).
 */
public record WeekProgressResponse(LocalDate weekStart, Integer sessions, Long durationSeconds, BigDecimal volumeKg) {}
