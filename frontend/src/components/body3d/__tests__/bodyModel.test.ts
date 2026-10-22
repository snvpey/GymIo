import {
  clampPitch,
  decodeBase64,
  decodeMesh,
  heatmapColors,
  isTap,
  mixColor,
  MODEL_MUSCLE_CODES,
} from "../bodyModel";

describe("bodyModel", () => {
  it("decodes base64 like the platform decoder", () => {
    const bytes = new Uint8Array(decodeBase64("AAECAwT/"));
    expect(Array.from(bytes)).toEqual([0, 1, 2, 3, 4, 255]);
    expect(Array.from(new Uint8Array(decodeBase64("YQ==")))).toEqual([97]);
  });

  it("ships one mesh per muscle of the 2D body map, plus CORE", () => {
    expect(MODEL_MUSCLE_CODES.sort()).toEqual(
      [
        "ABS", "ADDUCTORS", "BICEPS", "CALVES", "CHEST", "CORE", "FOREARMS", "GLUTES", "HAMSTRINGS",
        "LATS", "LOWER_BACK", "QUADRICEPS", "SHOULDERS", "TRICEPS", "UPPER_BACK",
      ].sort(),
    );
  });

  it("decodes consistent geometry", () => {
    for (const code of ["BODY", ...MODEL_MUSCLE_CODES]) {
      const mesh = decodeMesh(code)!;
      const vertexCount = mesh.positions.length / 3;
      expect(Number.isInteger(vertexCount)).toBe(true);
      expect(mesh.indices.length % 3).toBe(0);
      expect(Math.max(...Array.from(mesh.indices))).toBeLessThan(vertexCount);
      // Whole body between the feet (y = 0) and the top of the head (~1.8 m).
      for (let i = 1; i < mesh.positions.length; i += 3) {
        expect(mesh.positions[i]).toBeGreaterThanOrEqual(-0.01);
        expect(mesh.positions[i]).toBeLessThan(1.85);
      }
    }
    expect(decodeMesh("NOT_A_MUSCLE")).toBeNull();
  });

  it("puts the chest in front and the lats behind (three.js: front = +z)", () => {
    const meanZ = (code: string) => {
      const { positions } = decodeMesh(code)!;
      let sum = 0;
      for (let i = 2; i < positions.length; i += 3) sum += positions[i];
      return sum / (positions.length / 3);
    };
    expect(meanZ("CHEST")).toBeGreaterThan(0);
    expect(meanZ("LATS")).toBeLessThan(0);
  });

  it("builds a heatmap where the busiest muscle is hot and idle muscles are left out", () => {
    const colors = heatmapColors({ CHEST: 1000, BICEPS: 500, CALVES: 0 }, "#000000", "#ff0000");
    expect(colors.CHEST).toBe("#ff0000");
    expect(colors.BICEPS).toBe(mixColor("#000000", "#ff0000", 0.625));
    expect(colors.CALVES).toBeUndefined();
    expect(heatmapColors({}, "#000000", "#ff0000")).toEqual({});
  });

  it("separates taps from drags and clamps the tilt", () => {
    expect(isTap(2, -3)).toBe(true);
    expect(isTap(12, 0)).toBe(false);
    expect(clampPitch(2)).toBe(0.5);
    expect(clampPitch(-2)).toBe(-0.5);
  });
});
