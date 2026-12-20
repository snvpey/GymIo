package com.gymio.session.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * Progrès screen (GYM-211): the last weeks, oldest first, the current week last, and the days with
 * at least one completed session over the current and the previous week (training log).
 */
public record WeeklyProgressResponse(List<WeekProgressResponse> weeks, List<LocalDate> trainingDays) {}
