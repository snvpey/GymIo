/**
 * GYM-157: exercises that can be done at home with no equipment (a chair, a wall, a door frame or a
 * towel count as "no equipment"). The catalog does not store the dataset's equipment field, only a
 * measurement profile inferred from it (BODYWEIGHT_REPS also covers assisted machines, balls and
 * rollers), so the list is picked by hand from the body weight exercises that have a video, and
 * covers every big muscle group. Resolved through /exercises/by-codes like the workout examples.
 */
export const NO_EQUIPMENT_EXERCISE_CODES: readonly string[] = [
  // Pectoraux et triceps
  "OG_0662_PUSH_UP",
  "OG_3211_KNEELING_PUSH_UP_MALE",
  "OG_0493_INCLINE_PUSH_UP",
  "OG_0279_DECLINE_PUSH_UP",
  "OG_1311_WIDE_HAND_PUSH_UP",
  "OG_0699_SHOULDER_TAP_PUSH_UP",
  "OG_1274_DEEP_PUSH_UP",
  "OG_0283_DIAMOND_PUSH_UP",
  "OG_0815_TRICEPS_DIPS_FLOOR",
  "OG_0129_BENCH_DIP_KNEES_BENT",
  "OG_0471_HANDSTAND_PUSH_UP",
  "OG_1772_ELBOW_LIFT_REVERSE_PUSH_UP",
  // Dos et biceps
  "OG_3167_BODYWEIGHT_SQUATTING_ROW_WITH_TOWEL",
  "OG_3165_BODYWEIGHT_STANDING_ROW_WITH_TOWEL",
  "OG_1773_ONE_ARM_TOWEL_ROW",
  "OG_0499_INVERTED_ROW",
  "OG_2300_INVERTED_ROW_BENT_KNEES",
  "OG_1769_BODYWEIGHT_SIDE_LYING_BICEPS_CURL",
  "OG_1770_BICEPS_LEG_CONCENTRATION_CURL",
  // Abdos et gainage
  "OG_0274_CRUNCH_FLOOR",
  "OG_0872_REVERSE_CRUNCH",
  "OG_0635_OBLIQUE_CRUNCHES_FLOOR",
  "OG_0687_RUSSIAN_TWIST",
  "OG_0630_MOUNTAIN_CLIMBER",
  "OG_0276_DEAD_BUG",
  "OG_0464_FRONT_PLANK_WITH_TWIST",
  "OG_0705_SIDE_BRIDGE_V_2",
  "OG_0689_SEATED_LEG_RAISE",
  "OG_0459_FLUTTER_KICKS",
  // Jambes et fessiers
  "OG_0514_JUMP_SQUAT",
  "OG_1685_SQUAT_TO_OVERHEAD_REACH",
  "OG_1460_WALKING_LUNGE",
  "OG_3470_FORWARD_LUNGE_MALE",
  "OG_2368_SPLIT_SQUATS",
  "OG_3769_CURTSEY_SQUAT",
  "OG_1489_SISSY_SQUAT",
  "OG_1420_KNEELING_JUMP_SQUAT",
  "OG_3194_FRANKENSTEIN_SQUAT",
  "OG_3013_LOW_GLUTE_BRIDGE_ON_FLOOR",
  "OG_3561_GLUTE_BRIDGE_MARCH",
  "OG_3645_SINGLE_LEG_BRIDGE_WITH_OUTSTRETCHED_LEG",
  "OG_0795_STANDING_SINGLE_LEG_CURL",
  "OG_1373_BODYWEIGHT_STANDING_CALF_RAISE",
  "OG_1387_ONE_LEG_FLOOR_CALF_RAISE",
  // Cardio
  "OG_1160_BURPEE",
  "OG_3224_JACK_JUMP_MALE",
  "OG_3360_BEAR_CRAWL",
  "OG_3361_SKATER_HOPS",
];

const NO_EQUIPMENT_CODE_SET = new Set(NO_EQUIPMENT_EXERCISE_CODES);

export function isNoEquipmentExercise(exercise: { code: string }): boolean {
  return NO_EQUIPMENT_CODE_SET.has(exercise.code);
}
