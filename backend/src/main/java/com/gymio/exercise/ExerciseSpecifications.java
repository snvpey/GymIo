package com.gymio.exercise;

import com.gymio.common.enums.MeasurementProfile;
import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

/** Criteria filters for {@link Exercise}, built via subqueries since the child tables have no mapped collection on Exercise. */
final class ExerciseSpecifications {

    private ExerciseSpecifications() {}

    static Specification<Exercise> visibleToUser(UUID userId) {
        return (root, query, cb) -> cb.or(
                cb.isTrue(root.get("systemExercise")), cb.equal(root.get("ownerUser").get("id"), userId));
    }

    /** GYM-198: the catalog shipped with the app. */
    static Specification<Exercise> systemOnly() {
        return (root, query, cb) -> cb.isTrue(root.get("systemExercise"));
    }

    /** GYM-198: the exercises this user created (never part of the shipped catalog). */
    static Specification<Exercise> ownedBy(UUID userId) {
        return (root, query, cb) -> cb.and(
                cb.isFalse(root.get("systemExercise")), cb.equal(root.get("ownerUser").get("id"), userId));
    }

    static Specification<Exercise> hasMuscle(String muscleCode) {
        return (root, query, cb) -> {
            var subquery = query.subquery(UUID.class);
            var exerciseMuscle = subquery.from(ExerciseMuscle.class);
            subquery.select(exerciseMuscle.get("exercise").get("id"))
                    .where(cb.equal(exerciseMuscle.get("muscle").get("code"), muscleCode));
            return root.get("id").in(subquery);
        };
    }

    static Specification<Exercise> hasAnyMuscle(Set<String> muscleCodes) {
        return (root, query, cb) -> {
            var subquery = query.subquery(UUID.class);
            var exerciseMuscle = subquery.from(ExerciseMuscle.class);
            subquery.select(exerciseMuscle.get("exercise").get("id"))
                    .where(exerciseMuscle.get("muscle").get("code").in(muscleCodes));
            return root.get("id").in(subquery);
        };
    }

    static Specification<Exercise> hasMeasurementProfile(MeasurementProfile profile) {
        return (root, query, cb) -> {
            var subquery = query.subquery(UUID.class);
            var exerciseProfile = subquery.from(ExerciseMeasurementProfile.class);
            subquery.select(exerciseProfile.get("exercise").get("id"))
                    .where(cb.equal(exerciseProfile.get("profile"), profile));
            return root.get("id").in(subquery);
        };
    }

    static Specification<Exercise> codeIn(Collection<String> codes) {
        return (root, query, cb) -> root.get("code").in(codes);
    }

    static Specification<Exercise> nameContains(String query, String locale) {
        return (root, cq, cb) -> {
            var subquery = cq.subquery(UUID.class);
            var translation = subquery.from(ExerciseTranslation.class);
            subquery.select(translation.get("exercise").get("id"))
                    .where(
                            cb.equal(translation.get("locale"), locale),
                            cb.like(cb.lower(translation.get("name")), "%" + query.toLowerCase() + "%"));
            return root.get("id").in(subquery);
        };
    }
}
