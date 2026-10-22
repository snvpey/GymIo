package com.gymio.program.dto;

import com.gymio.workout.dto.WorkoutDetailResponse;

public record ProgramDayResponse(int dayIndex, WorkoutDetailResponse workout) {}
