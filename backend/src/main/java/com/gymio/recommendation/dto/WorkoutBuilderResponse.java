package com.gymio.recommendation.dto;

import java.util.List;

/**
 * {@code alternatives} (KAN-75, "modifier") : candidats validés par le Rules Engine, dans l'ordre
 * du classement, que l'utilisateur peut mettre à la place d'un exercice proposé. Limité à
 * {@code WorkoutBuilderService.MAX_ALTERNATIVES} entrées.
 */
public record WorkoutBuilderResponse(
        List<ProposedSessionResponse> sessions, List<String> warnings, List<ProposedExerciseResponse> alternatives) {}
