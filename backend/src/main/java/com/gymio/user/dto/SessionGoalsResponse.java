package com.gymio.user.dto;

/** Session goals of the user (GYM-212): null when the user did not set that goal. */
public record SessionGoalsResponse(Integer sessionsPerWeek, Integer sessionsPerMonth, Integer sessionsPerYear) {}
