package com.gymio.constraint.dto;

import com.gymio.constraint.BodyArea;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/** Full replacement of the user's constrained body areas. An empty list clears them. */
public record PhysicalConstraintsRequest(@NotNull List<@NotNull BodyArea> bodyAreas) {}
