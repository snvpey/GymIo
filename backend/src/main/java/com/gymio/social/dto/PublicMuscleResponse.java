package com.gymio.social.dto;

/** A muscle worked over the last 30 days on a public profile, with its number of sets. */
public record PublicMuscleResponse(String muscleCode, String muscleName, long setsCount) {}
