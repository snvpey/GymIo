package com.gymio.session.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/**
 * Adds an exercise to a session that's already in progress, without touching the underlying
 * Workout template — see the note on {@link com.gymio.session.SessionExercise} explaining why
 * session exercises never reference WorkoutExercise directly.
 */
public record AddSessionExerciseRequest(@NotNull UUID exerciseId, Integer plannedRestSeconds) {}
