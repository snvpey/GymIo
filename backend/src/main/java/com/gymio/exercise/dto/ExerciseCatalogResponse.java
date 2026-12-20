package com.gymio.exercise.dto;

import java.util.List;

/**
 * GYM-198. The catalog's system exercises, as installed with the app. {@code exercises} is null
 * when the app already has this {@code version}: nothing to download.
 */
public record ExerciseCatalogResponse(String version, List<ExerciseSummaryResponse> exercises) {}
