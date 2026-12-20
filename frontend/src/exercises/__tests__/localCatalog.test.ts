// GYM-198: the catalog installed with the app, searched on the phone, refreshed in the background.
jest.mock("@/services/apiClient", () => ({
  apiClient: { get: jest.fn(), post: jest.fn() },
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import { exerciseService, ExerciseSummary } from "@/services/exerciseService";
import {
  addOwnExercise,
  clearOwnExercises,
  findLocalByCodes,
  muscleMatchTier,
  searchLocalByMuscles,
  searchLocalExercises,
  syncExerciseCatalog,
  useLocalCatalog,
} from "../localCatalog";

const mockedGet = apiClient.get as jest.Mock;
const bundled = require("@/data/exerciseCatalog.json") as { version: string; exercises: ExerciseSummary[] };

function exercise(id: string, overrides: Partial<ExerciseSummary> = {}): ExerciseSummary {
  return {
    id,
    code: `CODE_${id}`,
    name: `Exercice ${id}`,
    systemExercise: true,
    movementType: null,
    measurementProfiles: ["WEIGHTED_REPS"],
    muscles: [{ muscleCode: "CHEST", role: "PRIMARY" }],
    photoUrl: null,
    videoUrl: null,
    mediaAttribution: null,
    ...overrides,
  };
}

const set = (...values: string[]) => new Set(values);

describe("localCatalog", () => {
  beforeEach(() => {
    mockedGet.mockReset();
    useLocalCatalog.setState({ version: bundled.version, catalog: bundled.exercises, own: [] });
  });

  it("ships the whole catalog, ordered by id like the backend", () => {
    expect(bundled.exercises.length).toBeGreaterThan(1000);
    const ids = bundled.exercises.map((e) => e.id);
    expect(ids).toEqual([...ids].sort());
    expect(bundled.exercises.every((e) => e.systemExercise && e.name && e.muscles.length > 0)).toBe(true);
  });

  it("pages the list without any request, own exercises first", async () => {
    addOwnExercise(exercise("zz-mine", { systemExercise: false, name: "Mon développé" }));

    const first = await exerciseService.search({}, 0, 10);
    expect(mockedGet).not.toHaveBeenCalled();
    expect(first.content).toHaveLength(10);
    expect(first.content[0].id).toBe("zz-mine");
    expect(first.last).toBe(false);

    const lastPage = Math.floor(bundled.exercises.length / 10);
    expect(searchLocalExercises({}, lastPage, 10).last).toBe(true);
  });

  it("filters by French name without accents, by muscle and by measurement profile", () => {
    useLocalCatalog.setState({
      catalog: [
        exercise("a", { name: "Développé couché" }),
        exercise("b", { name: "Squat", muscles: [{ muscleCode: "QUADRICEPS", role: "PRIMARY" }], measurementProfiles: ["BODYWEIGHT_REPS"] }),
      ],
    });
    expect(searchLocalExercises({ q: "developpe" }, 0, 10).content.map((e) => e.id)).toEqual(["a"]);
    expect(searchLocalExercises({ muscle: "QUADRICEPS" }, 0, 10).content.map((e) => e.id)).toEqual(["b"]);
    expect(searchLocalExercises({ measurementProfile: "BODYWEIGHT_REPS" }, 0, 10).content.map((e) => e.id)).toEqual(["b"]);
  });

  it("resolves codes in the order asked and reports the unknown ones", () => {
    useLocalCatalog.setState({ catalog: [exercise("a"), exercise("b")] });
    const { found, missing } = findLocalByCodes(["CODE_b", "NEW", "CODE_a", "CODE_b"]);
    expect(found.map((e) => e.id)).toEqual(["b", "a"]);
    expect(missing).toEqual(["NEW"]);
  });

  it("only asks the backend for codes the phone does not know, and survives its failure", async () => {
    useLocalCatalog.setState({ catalog: [exercise("a")] });
    mockedGet.mockResolvedValueOnce([exercise("n", { code: "NEW" })]);
    const result = await exerciseService.getByCodes(["NEW", "CODE_a"]);
    expect(mockedGet).toHaveBeenCalledWith("/exercises/by-codes?codes=NEW");
    expect(result.map((e) => e.code)).toEqual(["NEW", "CODE_a"]);

    mockedGet.mockRejectedValueOnce(new Error("asleep"));
    expect((await exerciseService.getByCodes(["OTHER", "CODE_a"])).map((e) => e.code)).toEqual(["CODE_a"]);
  });

  it("ranks muscles like the backend's MuscleMatchRanking", () => {
    expect(muscleMatchTier(set("CHEST"), set("TRICEPS"), set("CHEST"), set("TRICEPS"))).toBe(1);
    expect(muscleMatchTier(set("CHEST"), set("SHOULDERS"), set("CHEST"), set("TRICEPS"))).toBe(2);
    expect(muscleMatchTier(set("CHEST"), set("TRICEPS"), set("CHEST"), set())).toBe(2);
    expect(muscleMatchTier(set("TRICEPS"), set("CHEST"), set("CHEST"), set("TRICEPS"))).toBe(3);
    expect(muscleMatchTier(set("CHEST", "SHOULDERS"), set("TRICEPS"), set("CHEST"), set("BICEPS"))).toBe(4);
    expect(muscleMatchTier(set("TRICEPS"), set("SHOULDERS"), set(), set("TRICEPS"))).toBe(5);
    expect(muscleMatchTier(set("QUADRICEPS"), set("GLUTES"), set("CHEST"), set("TRICEPS"))).toBe(0);
    expect(muscleMatchTier(set("CHEST"), set("TRICEPS"), set(), set())).toBe(0);
  });

  it("sorts muscle results by tier, then own exercises, then name", () => {
    useLocalCatalog.setState({
      catalog: [
        exercise("1", { name: "B", muscles: [{ muscleCode: "CHEST", role: "PRIMARY" }, { muscleCode: "SHOULDERS", role: "PRIMARY" }] }),
        exercise("2", { name: "A" }),
        exercise("3", { name: "C", muscles: [{ muscleCode: "BACK", role: "PRIMARY" }] }),
      ],
      own: [exercise("4", { name: "Z", systemExercise: false })],
    });
    expect(searchLocalByMuscles(["CHEST"], []).map((r) => [r.exercise.id, r.matchTier])).toEqual([
      ["4", 1],
      ["2", 1],
      ["1", 4],
    ]);
  });

  it("keeps the catalog when the backend says it is up to date, replaces it when the version changed", async () => {
    const queryClient = new QueryClient();
    mockedGet.mockImplementation((path: string) =>
      Promise.resolve(path.startsWith("/exercises/mine") ? [] : { version: bundled.version, exercises: null }),
    );
    await syncExerciseCatalog(queryClient);
    expect(mockedGet).toHaveBeenCalledWith(`/exercises/catalog?version=${bundled.version}`);
    expect(useLocalCatalog.getState().catalog).toBe(bundled.exercises);

    const updated = [exercise("b"), exercise("a")];
    mockedGet.mockImplementation((path: string) =>
      Promise.resolve(path.startsWith("/exercises/mine") ? [] : { version: "v2", exercises: updated }),
    );
    await syncExerciseCatalog(queryClient);
    expect(useLocalCatalog.getState().version).toBe("v2");
    expect(useLocalCatalog.getState().catalog.map((e) => e.id)).toEqual(["a", "b"]);
    expect(JSON.parse((await AsyncStorage.getItem("gymio.exerciseCatalog.v1")) as string).version).toBe("v2");
  });

  it("keeps the local copies when the backend cannot answer, and forgets own exercises on sign-out", async () => {
    addOwnExercise(exercise("mine", { systemExercise: false }));
    mockedGet.mockRejectedValue(new Error("offline"));
    await syncExerciseCatalog(new QueryClient());
    expect(useLocalCatalog.getState().own.map((e) => e.id)).toEqual(["mine"]);
    expect(useLocalCatalog.getState().catalog).toBe(bundled.exercises);

    clearOwnExercises();
    expect(useLocalCatalog.getState().own).toEqual([]);
  });
});
