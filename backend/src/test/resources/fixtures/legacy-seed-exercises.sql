-- Test fixture: the 11 hand-seeded exercises from 011-exercise-seed.yaml.
-- 020-delete-exercises-without-video removes them from any database where no workout references
-- them (prod, test), but several integration tests still build their scenarios on these codes.
-- Copied as-is from 011; only executed by LegacyExerciseFixtures when BENCH_PRESS is missing.
INSERT INTO exercises (id, code, is_system_exercise, movement_type, estimated_calories_per_minute)
VALUES
(gen_random_uuid(), 'BENCH_PRESS', true, 'PUSH', 8),
(gen_random_uuid(), 'SQUAT', true, 'SQUAT', 9),
(gen_random_uuid(), 'DEADLIFT', true, 'HINGE', 9),
(gen_random_uuid(), 'PULL_UP', true, 'PULL', 8),
(gen_random_uuid(), 'PUSH_UP', true, 'PUSH', 7),
(gen_random_uuid(), 'OVERHEAD_PRESS', true, 'PUSH', 7),
(gen_random_uuid(), 'BICEP_CURL', true, 'PULL', 4),
(gen_random_uuid(), 'TRICEPS_DIP', true, 'PUSH', 7),
(gen_random_uuid(), 'PLANK', true, 'ISOMETRIC', 4),
(gen_random_uuid(), 'FARMER_WALK', true, 'CARRY', 8),
(gen_random_uuid(), 'CALF_RAISE', true, 'PUSH', 4);

INSERT INTO exercise_translations (id, exercise_id, locale, name, description)
SELECT gen_random_uuid(), exercises.id, 'fr-FR', t.name, t.description
FROM exercises
JOIN (VALUES
  ('BENCH_PRESS', 'Développé couché', 'Exercice de poussée horizontale au banc, à la barre ou aux haltères.'),
  ('SQUAT', 'Squat', 'Flexion des jambes en charge, pieds à plat au sol.'),
  ('DEADLIFT', 'Soulevé de terre', 'Extension de hanche depuis le sol, dos plat.'),
  ('PULL_UP', 'Traction', 'Tirage vertical du corps vers une barre fixe.'),
  ('PUSH_UP', 'Pompe', 'Poussée horizontale au poids du corps, appui au sol.'),
  ('OVERHEAD_PRESS', 'Développé militaire', 'Poussée verticale au-dessus de la tête.'),
  ('BICEP_CURL', 'Curl biceps', 'Flexion du coude en charge.'),
  ('TRICEPS_DIP', 'Dips', 'Extension du coude en appui sur des barres parallèles ou un banc.'),
  ('PLANK', 'Planche', 'Maintien isométrique en appui sur les avant-bras et les pieds.'),
  ('FARMER_WALK', 'Marche du fermier', 'Marche en portant une charge lourde dans chaque main.'),
  ('CALF_RAISE', 'Extension mollets', 'Extension de la cheville en charge.')
) AS t(exercise_code, name, description) ON t.exercise_code = exercises.code;

INSERT INTO exercise_measurement_profiles (id, exercise_id, profile)
SELECT gen_random_uuid(), exercises.id, t.profile
FROM exercises
JOIN (VALUES
  ('BENCH_PRESS', 'WEIGHTED_REPS'),
  ('SQUAT', 'WEIGHTED_REPS'),
  ('DEADLIFT', 'WEIGHTED_REPS'),
  ('PULL_UP', 'BODYWEIGHT_REPS'),
  ('PULL_UP', 'WEIGHTED_REPS'),
  ('PUSH_UP', 'BODYWEIGHT_REPS'),
  ('OVERHEAD_PRESS', 'WEIGHTED_REPS'),
  ('BICEP_CURL', 'WEIGHTED_REPS'),
  ('TRICEPS_DIP', 'BODYWEIGHT_REPS'),
  ('TRICEPS_DIP', 'WEIGHTED_REPS'),
  ('PLANK', 'TIME'),
  ('PLANK', 'WEIGHTED_TIME'),
  ('FARMER_WALK', 'WEIGHTED_TIME'),
  ('CALF_RAISE', 'BODYWEIGHT_REPS'),
  ('CALF_RAISE', 'WEIGHTED_REPS')
) AS t(exercise_code, profile) ON t.exercise_code = exercises.code;

INSERT INTO exercise_muscles (id, exercise_id, muscle_id, role)
SELECT gen_random_uuid(), exercises.id, muscles.id, t.role
FROM exercises
JOIN (VALUES
  ('BENCH_PRESS', 'CHEST', 'PRIMARY'),
  ('BENCH_PRESS', 'TRICEPS', 'SECONDARY'),
  ('BENCH_PRESS', 'SHOULDERS', 'SECONDARY'),
  ('SQUAT', 'QUADRICEPS', 'PRIMARY'),
  ('SQUAT', 'GLUTES', 'SECONDARY'),
  ('SQUAT', 'HAMSTRINGS', 'SECONDARY'),
  ('DEADLIFT', 'HAMSTRINGS', 'PRIMARY'),
  ('DEADLIFT', 'GLUTES', 'SECONDARY'),
  ('DEADLIFT', 'BACK', 'SECONDARY'),
  ('PULL_UP', 'BACK', 'PRIMARY'),
  ('PULL_UP', 'BICEPS', 'SECONDARY'),
  ('PUSH_UP', 'CHEST', 'PRIMARY'),
  ('PUSH_UP', 'TRICEPS', 'SECONDARY'),
  ('PUSH_UP', 'SHOULDERS', 'SECONDARY'),
  ('OVERHEAD_PRESS', 'SHOULDERS', 'PRIMARY'),
  ('OVERHEAD_PRESS', 'TRICEPS', 'SECONDARY'),
  ('BICEP_CURL', 'BICEPS', 'PRIMARY'),
  ('TRICEPS_DIP', 'TRICEPS', 'PRIMARY'),
  ('TRICEPS_DIP', 'CHEST', 'SECONDARY'),
  ('PLANK', 'CORE', 'PRIMARY'),
  ('FARMER_WALK', 'CORE', 'PRIMARY'),
  ('FARMER_WALK', 'BACK', 'SECONDARY'),
  ('CALF_RAISE', 'CALVES', 'PRIMARY')
) AS t(exercise_code, muscle_code, role)
  ON t.exercise_code = exercises.code
JOIN muscles ON muscles.code = t.muscle_code;
