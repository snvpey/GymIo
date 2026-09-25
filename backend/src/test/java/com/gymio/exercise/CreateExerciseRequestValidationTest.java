package com.gymio.exercise;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.common.enums.MeasurementProfile;
import com.gymio.common.enums.MuscleRole;
import com.gymio.exercise.dto.CreateExerciseRequest;
import com.gymio.exercise.dto.MuscleTargetRequest;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class CreateExerciseRequestValidationTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void rejectsRequestWithoutMeasurementProfile() {
        var request = new CreateExerciseRequest(
                "Custom Exercise", null, null, null, Set.of(), List.of(new MuscleTargetRequest("CHEST", MuscleRole.PRIMARY)), null, null);

        Set<ConstraintViolation<CreateExerciseRequest>> violations = validator.validate(request);

        assertThat(violations).anyMatch(v -> v.getPropertyPath().toString().equals("measurementProfiles"));
    }

    @Test
    void rejectsRequestWithoutMuscle() {
        var request =
                new CreateExerciseRequest("Custom Exercise", null, null, null, Set.of(MeasurementProfile.TIME), List.of(), null, null);

        Set<ConstraintViolation<CreateExerciseRequest>> violations = validator.validate(request);

        assertThat(violations).anyMatch(v -> v.getPropertyPath().toString().equals("muscles"));
    }

    @Test
    void acceptsCompleteRequest() {
        var request = new CreateExerciseRequest(
                "Custom Exercise",
                "Description",
                "PUSH",
                null,
                Set.of(MeasurementProfile.WEIGHTED_REPS),
                List.of(new MuscleTargetRequest("CHEST", MuscleRole.PRIMARY)),
                null,
                null);

        assertThat(validator.validate(request)).isEmpty();
    }
}
