package com.gymio.program.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ProgramDetailResponse(UUID id, String name, List<ProgramDayResponse> days, Instant createdAt) {}
