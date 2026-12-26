package com.gymio.fonte.dto;

/** GYM-215: the signed-in user's Fonte total, what they earned today and the daily cap. */
public record FonteSummaryResponse(long total, long earnedToday, int dailyCap) {}
