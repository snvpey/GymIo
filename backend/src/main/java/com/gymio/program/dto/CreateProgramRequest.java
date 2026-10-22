package com.gymio.program.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CreateProgramRequest(
        @NotBlank @Size(max = 120) String name,
        @Positive Integer estimatedDurationMinutes,
        @NotEmpty @Size(max = 7) @Valid List<ProgramDayRequest> days) {}
