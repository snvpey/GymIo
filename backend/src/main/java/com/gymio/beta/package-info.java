/**
 * BETA features (Besoin.txt sections 45-47): statistical comparison and inter-exercise
 * estimation. Both are explicitly experimental, must be clearly marked BETA, must be disableable
 * (via {@code UserPreference.betaFeaturesEnabled}), and must never present a result as absolute
 * truth. Both rely on the one deliberately cross-user query in the backend
 * ({@code SessionExerciseRepository.findByExercise_Id}) but only ever emit anonymized aggregates
 * (averages, ratios, sample sizes) — never a single other user's raw data.
 */
package com.gymio.beta;
