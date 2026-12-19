// GYM-155: female mannequin, same groups and codes as the male one, picked from the sex answer
// or, with "non précisé", from the choice made in Profil.
jest.mock("@/utils/secureStorage", () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => void store.set(key, value)),
      removeItem: jest.fn(async (key: string) => void store.delete(key)),
      __store: store,
    },
  };
});

import { secureStorage } from "@/utils/secureStorage";
import { BODY_MESH_KEY, decodeMesh, MODEL_HEIGHT, MODEL_MUSCLE_CODES, resolveBodyVariant } from "../bodyModel";
import { BODY_MODEL_MESHES as FEMALE_MESHES } from "../femaleBodyModelData";
import { useBodyModelChoice } from "../useBodyVariant";

const storage = (secureStorage as unknown as { __store: Map<string, string> }).__store;

describe("resolveBodyVariant", () => {
  it("follows the sex answer", () => {
    expect(resolveBodyVariant("FEMALE", "male")).toBe("female");
    expect(resolveBodyVariant("MALE", "female")).toBe("male");
  });

  it("uses the choice from Profil when the sex is not specified or unanswered", () => {
    expect(resolveBodyVariant("NOT_SPECIFIED", "female")).toBe("female");
    expect(resolveBodyVariant(null, "female")).toBe("female");
    expect(resolveBodyVariant(undefined)).toBe("male");
    expect(resolveBodyVariant("NOT_SPECIFIED")).toBe("male");
  });
});

describe("female model", () => {
  it("has exactly the same groups as the male model", () => {
    expect(Object.keys(FEMALE_MESHES).sort()).toEqual([BODY_MESH_KEY, ...MODEL_MUSCLE_CODES].sort());
  });

  it("decodes consistent geometry, separate from the male one", () => {
    for (const code of [BODY_MESH_KEY, ...MODEL_MUSCLE_CODES]) {
      const female = decodeMesh(code, "female")!;
      const male = decodeMesh(code, "male")!;
      expect(female).not.toBe(male);
      const vertexCount = female.positions.length / 3;
      expect(Number.isInteger(vertexCount)).toBe(true);
      expect(female.normals.length).toBe(female.positions.length);
      expect(female.shade.length).toBe(female.positions.length);
      let maxIndex = 0;
      for (const index of female.indices) maxIndex = Math.max(maxIndex, index);
      expect(maxIndex).toBeLessThan(vertexCount);
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 1; i < female.positions.length; i += 3) {
        minY = Math.min(minY, female.positions[i]);
        maxY = Math.max(maxY, female.positions[i]);
      }
      expect(minY).toBeGreaterThanOrEqual(-0.01);
      expect(maxY).toBeLessThanOrEqual(MODEL_HEIGHT + 0.01);
    }
  });

  it("caches each variant separately", () => {
    expect(decodeMesh("CHEST", "female")).toBe(decodeMesh("CHEST", "female"));
    expect(decodeMesh("CHEST")).toBe(decodeMesh("CHEST", "male"));
  });
});

describe("useBodyModelChoice", () => {
  beforeEach(() => {
    storage.clear();
    useBodyModelChoice.setState({ choice: "male", loaded: false });
  });

  it("keeps the choice on the device", async () => {
    useBodyModelChoice.getState().setChoice("female");
    expect(useBodyModelChoice.getState().choice).toBe("female");
    expect(storage.get("gymio.bodyModel.choice")).toBe("female");
  });

  it("restores the saved choice and ignores unknown values", async () => {
    storage.set("gymio.bodyModel.choice", "female");
    useBodyModelChoice.getState().load();
    await new Promise((resolve) => setImmediate(resolve));
    expect(useBodyModelChoice.getState().choice).toBe("female");

    storage.set("gymio.bodyModel.choice", "robot");
    useBodyModelChoice.setState({ choice: "male", loaded: false });
    useBodyModelChoice.getState().load();
    await new Promise((resolve) => setImmediate(resolve));
    expect(useBodyModelChoice.getState().choice).toBe("male");
  });
});
