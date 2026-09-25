package com.gymio.ai;

import java.util.UUID;

/** A single Rules-Engine-validated candidate, as much as the AI is allowed to see. */
public record CandidateSummary(UUID exerciseId, String code, String name, String movementType, int score) {}
