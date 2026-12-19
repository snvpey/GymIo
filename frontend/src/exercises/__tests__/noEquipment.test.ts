// GYM-157: the "Sans matériel" category, its search and the "À la maison" workout examples.
jest.mock("@/services/apiClient", () => ({
  apiClient: { get: jest.fn(), put: jest.fn(), post: jest.fn(), uploadFile: jest.fn() },
}));

import { apiClient } from "@/services/apiClient";
import { ExerciseSummary, exerciseService } from "@/services/exerciseService";
import { WORKOUT_EXAMPLES } from "@/workouts/workoutExamples";
import { filterNoEquipmentResults } from "../exerciseSearch";
import { NO_EQUIPMENT_EXERCISE_CODES, isNoEquipmentExercise } from "../noEquipment";

const mockedGet = apiClient.get as jest.Mock;

function exercise(code: string, name: string, muscles: string[]): ExerciseSummary {
  return {
    id: code,
    code,
    name,
    systemExercise: true,
    movementType: null,
    measurementProfiles: ["BODYWEIGHT_REPS"],
    muscles: muscles.map((muscleCode, i) => ({ muscleCode, role: i === 0 ? "PRIMARY" : "SECONDARY" })),
    photoUrl: null,
    videoUrl: null,
    mediaAttribution: null,
  };
}

describe("no-equipment exercises", () => {
  it("has at least 30 distinct catalog exercises", () => {
    expect(NO_EQUIPMENT_EXERCISE_CODES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(NO_EQUIPMENT_EXERCISE_CODES).size).toBe(NO_EQUIPMENT_EXERCISE_CODES.length);
    for (const code of NO_EQUIPMENT_EXERCISE_CODES) expect(code).toMatch(/^OG_\d{4}_[A-Z0-9_]+$/);
  });

  it("is what every 'À la maison' example is made of", () => {
    const home = WORKOUT_EXAMPLES.filter((e) => e.key.startsWith("home-"));
    expect(home.map((e) => e.key)).toEqual(["home-full-body", "home-upper-body", "home-abs"]);
    for (const example of home) {
      for (const item of example.exercises) expect(isNoEquipmentExercise(item)).toBe(true);
    }
  });

  it("filters the list by body map selection and by name or muscle typed", () => {
    const list = [
      exercise("OG_0662_PUSH_UP", "Pompe", ["CHEST", "TRICEPS"]),
      exercise("OG_0274_CRUNCH_FLOOR", "Crunch au sol", ["ABS"]),
      exercise("OG_1460_WALKING_LUNGE", "Fentes marchées", ["GLUTES", "QUADRICEPS"]),
    ];
    const codes = (r: { exercise: ExerciseSummary }[]) => r.map((x) => x.exercise.code);

    expect(codes(filterNoEquipmentResults(list, { text: "", selectedCodes: [], typedMuscleCodes: [] }))).toHaveLength(3);
    expect(codes(filterNoEquipmentResults(list, { text: "", selectedCodes: ["TRICEPS"], typedMuscleCodes: [] }))).toEqual([
      "OG_0662_PUSH_UP",
    ]);
    expect(codes(filterNoEquipmentResults(list, { text: "fente", selectedCodes: [], typedMuscleCodes: [] }))).toEqual([
      "OG_1460_WALKING_LUNGE",
    ]);
    expect(codes(filterNoEquipmentResults(list, { text: "abdo", selectedCodes: [], typedMuscleCodes: ["ABS"] }))).toEqual([
      "OG_0274_CRUNCH_FLOOR",
    ]);
    expect(codes(filterNoEquipmentResults(list, { text: "pompe", selectedCodes: ["ABS"], typedMuscleCodes: [] }))).toEqual([]);
  });
});

describe("exerciseService.getByCodes", () => {
  beforeEach(() => mockedGet.mockReset());

  it("sends at most 50 codes per call and keeps the order", async () => {
    mockedGet.mockImplementation(async (url: string) =>
      decodeURIComponent(url.split("codes=")[1])
        .split(",")
        .map((code) => exercise(code, code, [])),
    );
    const codes = Array.from({ length: 120 }, (_, i) => `OG_${String(i).padStart(4, "0")}_X`);

    const found = await exerciseService.getByCodes(codes);

    expect(mockedGet).toHaveBeenCalledTimes(3);
    expect(found.map((e) => e.code)).toEqual(codes);
  });
});
