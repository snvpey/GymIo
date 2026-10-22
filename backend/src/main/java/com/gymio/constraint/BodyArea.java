package com.gymio.constraint;

import java.util.Set;

/**
 * Closed list of body areas a user can flag as "constrained" (BESOIN.md section 41). A closed code
 * list instead of free text is the "collecte minimale" requirement: no symptom, no severity, no
 * medical vocabulary, nothing that reads like a diagnosis.
 *
 * <p>{@link #loadedMuscleCodes} is a deliberately conservative, deterministic heuristic: the
 * exercise catalog only knows which muscles an exercise works (no posture, no equipment, no joint
 * data), so an exercise is considered incompatible with an area as soon as it works one of the
 * muscles listed here, as PRIMARY or SECONDARY. It errs on the side of filtering too much rather
 * than too little. To be reviewed by product (KAN-76).
 */
public enum BodyArea {
    ANKLE(Set.of("CALVES", "CARDIO")),
    KNEE(Set.of("QUADRICEPS", "HAMSTRINGS", "CARDIO")),
    HIP(Set.of("GLUTES", "ADDUCTORS", "HAMSTRINGS")),
    LOWER_BACK(Set.of("LOWER_BACK")),
    SHOULDER(Set.of("SHOULDERS")),
    ELBOW(Set.of("BICEPS", "TRICEPS", "FOREARMS")),
    WRIST(Set.of("FOREARMS")),
    NECK(Set.of("UPPER_BACK"));

    private final Set<String> loadedMuscleCodes;

    BodyArea(Set<String> loadedMuscleCodes) {
        this.loadedMuscleCodes = loadedMuscleCodes;
    }

    public Set<String> loadedMuscleCodes() {
        return loadedMuscleCodes;
    }
}
