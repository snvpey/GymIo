package com.gymio.performance;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/** Level thresholds also apply to the openGym catalogue codes, the only ones left outside dev. */
class ExerciseLevelStandardsTest {

    @Test
    void openGymEquivalents_shareTheLegacyStandard() {
        assertThat(ExerciseLevelStandards.forCode("OG_0025_BARBELL_BENCH_PRESS")).isSameAs(ExerciseLevelStandards.forCode("BENCH_PRESS"));
        assertThat(ExerciseLevelStandards.forCode("OG_0043_BARBELL_FULL_SQUAT")).isSameAs(ExerciseLevelStandards.forCode("SQUAT"));
        assertThat(ExerciseLevelStandards.forCode("OG_0032_BARBELL_DEADLIFT")).isSameAs(ExerciseLevelStandards.forCode("DEADLIFT"));
        assertThat(ExerciseLevelStandards.forCode("OG_0652_PULL_UP")).isSameAs(ExerciseLevelStandards.forCode("PULL_UP"));
        assertThat(ExerciseLevelStandards.forCode("OG_0662_PUSH_UP")).isSameAs(ExerciseLevelStandards.forCode("PUSH_UP"));
        assertThat(ExerciseLevelStandards.forCode("OG_0814_TRICEPS_DIP")).isSameAs(ExerciseLevelStandards.forCode("TRICEPS_DIP"));
    }

    @Test
    void variants_keepTheDefaults() {
        assertThat(ExerciseLevelStandards.forCode("OG_0017_ASSISTED_PULL_UP")).isNull();
        assertThat(ExerciseLevelStandards.forCode("OG_0289_DUMBBELL_BENCH_PRESS")).isNull();
        assertThat(ExerciseLevelStandards.forCode(null)).isNull();
    }

    /** A typo in a mapped code would silently fall back on the defaults: check them against the import. */
    @Test
    void everyMappedOpenGymCode_existsInTheImport() throws IOException {
        String importChangelog;
        try (InputStream in = getClass().getResourceAsStream("/db/changelog/modules/017-opengym-exercise-import.yaml")) {
            assertThat(in).isNotNull();
            importChangelog = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        Matcher matcher = Pattern.compile("'(OG_[0-9]+_[A-Z0-9_]+)'").matcher(importChangelog);
        java.util.Set<String> imported = matcher.results().map(m -> m.group(1)).collect(Collectors.toSet());

        assertThat(ExerciseLevelStandards.BY_CODE.keySet().stream().filter(code -> code.startsWith("OG_")))
                .isNotEmpty()
                .allSatisfy(code -> assertThat(imported).contains(code));
    }
}
