package com.gymio.support;

import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

/**
 * Restores the 11 hand-seeded exercises (BENCH_PRESS, SQUAT, PULL_UP...) in an integration test
 * database. Migration 020 deletes every exercise without a video that no workout references, so
 * they no longer exist outside dev, while several controller tests are written around them.
 */
public final class LegacyExerciseFixtures {

    private static final String SCRIPT = "fixtures/legacy-seed-exercises.sql";

    private LegacyExerciseFixtures() {}

    public static synchronized void ensure(JdbcTemplate jdbcTemplate) {
        Integer present = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM exercises WHERE code = 'BENCH_PRESS'", Integer.class);
        if (present != null && present > 0) {
            return;
        }
        new ResourceDatabasePopulator(new ClassPathResource(SCRIPT)).execute(jdbcTemplate.getDataSource());
    }

    public static String idOf(JdbcTemplate jdbcTemplate, String code) {
        ensure(jdbcTemplate);
        return jdbcTemplate.queryForObject(
                "SELECT CAST(id AS varchar) FROM exercises WHERE code = ?", String.class, code);
    }
}
