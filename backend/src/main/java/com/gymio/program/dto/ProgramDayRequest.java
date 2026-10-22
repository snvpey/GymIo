package com.gymio.program.dto;

import com.gymio.workout.dto.WorkoutExerciseRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Un jour à sauvegarder. {@code name} vide : "<nom du programme> · Jour N". */
public record ProgramDayRequest(@Size(max = 150) String name, @NotEmpty @Valid List<WorkoutExerciseRequest> exercises) {}
