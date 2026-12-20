-- GYM-198. The exercise catalog installed with the app, in the shape of GET /api/exercises/catalog
-- (ExerciseSummaryResponse, French names) plus the muscle list of GET /api/muscles.
-- Exercises are ordered by id like the backend, which the version hash depends on.
select json_build_object(
  'exercises', (
    select coalesce(json_agg(to_jsonb(x) - 'uid' order by x.uid), '[]'::json) from (
      select
        e.id as uid,
        e.id::text as "id",
        e.code as "code",
        t.name as "name",
        true as "systemExercise",
        e.movement_type as "movementType",
        coalesce((select json_agg(p.profile order by p.profile)
                  from gymio.exercise_measurement_profiles p where p.exercise_id = e.id), '[]'::json) as "measurementProfiles",
        coalesce((select json_agg(json_build_object('muscleCode', m.code, 'role', em.role) order by m.code, em.role)
                  from gymio.exercise_muscles em join gymio.muscles m on m.id = em.muscle_id
                  where em.exercise_id = e.id), '[]'::json) as "muscles",
        e.photo_url as "photoUrl",
        e.video_url as "videoUrl",
        e.media_attribution as "mediaAttribution"
      from gymio.exercises e
      left join gymio.exercise_translations t on t.exercise_id = e.id and t.locale = 'fr-FR'
      where e.is_system_exercise
    ) x
  ),
  'muscles', (
    select coalesce(json_agg(y order by y.code), '[]'::json) from (
      select
        m.code as "code",
        mt.name as "name",
        parent.code as "parentCode",
        m.front_position_x as "frontPositionX",
        m.front_position_y as "frontPositionY",
        m.back_position_x as "backPositionX",
        m.back_position_y as "backPositionY"
      from gymio.muscles m
      left join gymio.muscle_translations mt on mt.muscle_id = m.id and mt.locale = 'fr-FR'
      left join gymio.muscles parent on parent.id = m.parent_muscle_id
    ) y
  )
) as catalog;
