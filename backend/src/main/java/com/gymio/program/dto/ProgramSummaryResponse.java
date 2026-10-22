package com.gymio.program.dto;

import java.time.Instant;
import java.util.UUID;

public record ProgramSummaryResponse(UUID id, String name, int dayCount, Instant createdAt) {}
