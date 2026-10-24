import {
  BODY_MESH_KEY,
  clampPitch,
  clampTargetY,
  clampZoom,
  decodeBase64,
  decodeMesh,
  heatmapColors,
  isTap,
  MAIN_COLOR,
  MAX_ZOOM,
  MIN_ZOOM,
  mixColor,
  MODEL_HEIGHT,
  MODEL_MUSCLE_CODES,
  nextSelectionState,
  selectableCodeForZone,
  selectionColors,
  SUB_COLOR,
} from "../bodyModel";

describe("bodyModel", () => {
  it("decodes base64 like the platform decoder", () => {
    const bytes = new Uint8Array(decodeBase64("AAECAwT/"));
    expect(Array.from(bytes)).toEqual([0, 1, 2, 3, 4, 255]);
    expect(Array.from(new Uint8Array(decodeBase64("YQ==")))).toEqual([97]);
  });

  it("ships one mesh per muscle group of the database, plus the neutral body", () => {
    expect([...MODEL_MUSCLE_CODES].sort()).toEqual(
      [
        "ABS", "ADDUCTORS", "BICEPS", "CALVES", "CHEST", "CORE", "FOREARMS", "GLUTES", "HAMSTRINGS",
        "LATS", "LOWER_BACK", "QUADRICEPS", "SHOULDERS", "TRICEPS", "UPPER_BACK",
      ].sort(),
    );
  });

  it("decodes consistent geometry, normals and border shading", () => {
    for (const code of [BODY_MESH_KEY, ...MODEL_MUSCLE_CODES]) {
      const mesh = decodeMesh(code)!;
      const vertexCount = mesh.positions.length / 3;
      expect(Number.isInteger(vertexCount)).toBe(true);
      expect(mesh.normals.length).toBe(mesh.positions.length);
      expect(mesh.shade.length).toBe(mesh.positions.length);
      expect(mesh.indices.length % 3).toBe(0);
      let maxIndex = 0;
      for (const index of mesh.indices) maxIndex = Math.max(maxIndex, index);
      expect(maxIndex).toBeLessThan(vertexCount);
      // One expect per check, not per vertex: the model has tens of thousands of vertices.
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 1; i < mesh.positions.length; i += 3) {
        minY = Math.min(minY, mesh.positions[i]);
        maxY = Math.max(maxY, mesh.positions[i]);
      }
      // Whole body between the feet (y = 0) and the top of the head.
      expect(minY).toBeGreaterThanOrEqual(-0.01);
      expect(maxY).toBeLessThanOrEqual(MODEL_HEIGHT + 0.01);
      let minLength = Infinity;
      let maxLength = 0;
      for (let i = 0; i < mesh.normals.length; i += 3) {
        const length = Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2]);
        minLength = Math.min(minLength, length);
        maxLength = Math.max(maxLength, length);
      }
      expect(minLength).toBeGreaterThan(0.9);
      expect(maxLength).toBeLessThan(1.1);
      let minShade = Infinity;
      let maxShade = -Infinity;
      for (const value of mesh.shade) {
        minShade = Math.min(minShade, value);
        maxShade = Math.max(maxShade, value);
      }
      expect(minShade).toBeGreaterThanOrEqual(0);
      expect(maxShade).toBeLessThanOrEqual(1);
    }
    expect(decodeMesh("NOT_A_MUSCLE")).toBeNull();
  });

  it("draws a darker rim on every muscle group", () => {
    for (const code of MODEL_MUSCLE_CODES) {
      const { shade } = decodeMesh(code)!;
      let min = Infinity;
      let max = -Infinity;
      for (const value of shade) {
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
      expect(min).toBeLessThan(0.5);
      expect(max).toBeGreaterThan(0.95);
    }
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
    expect(meanZ("QUADRICEPS")).toBeGreaterThan(meanZ("HAMSTRINGS"));
  });

  it("covers both sides of the body for every muscle", () => {
    for (const code of MODEL_MUSCLE_CODES) {
      const { positions } = decodeMesh(code)!;
      let left = 0;
      let right = 0;
      for (let i = 0; i < positions.length; i += 3) {
        if (positions[i] > 0.02) left++;
        if (positions[i] < -0.02) right++;
      }
      expect(left).toBeGreaterThan(0);
      expect(right).toBeGreaterThan(0);
    }
  });

  it("builds a heatmap where the busiest muscle is hot and idle muscles are left out", () => {
    const colors = heatmapColors({ CHEST: 1000, BICEPS: 500, CALVES: 0 }, "#000000", "#ff0000");
    expect(colors.CHEST).toBe("#ff0000");
    expect(colors.BICEPS).toBe(mixColor("#000000", "#ff0000", 0.625));
    expect(colors.CALVES).toBeUndefined();
    expect(heatmapColors({}, "#000000", "#ff0000")).toEqual({});
  });

  it("cycles a tapped muscle none -> primary -> secondary -> none", () => {
    expect(nextSelectionState(undefined)).toBe("main");
    expect(nextSelectionState("none")).toBe("main");
    expect(nextSelectionState("main")).toBe("sub");
    expect(nextSelectionState("sub")).toBe("none");
  });

  it("maps a tapped zone to a muscle the screen offers", () => {
    const leaves = new Set(["BICEPS", "ABS", "BACK"]);
    expect(selectableCodeForZone("BICEPS", leaves)).toBe("BICEPS");
    // CORE is not a leaf muscle: the obliques select the abs instead.
    expect(selectableCodeForZone("CORE", leaves)).toBe("ABS");
    expect(selectableCodeForZone("CORE", new Set(["CORE", "ABS"]))).toBe("CORE");
    expect(selectableCodeForZone("CALVES", leaves)).toBeNull();
    expect(selectableCodeForZone(BODY_MESH_KEY, leaves)).toBeNull();
  });

  it("colors the selection: primary red, secondary orange, BACK on the three back groups", () => {
    const leaves = new Set(["BICEPS", "CHEST", "ABS", "BACK", "LATS"]);
    const colors = selectionColors({ BICEPS: "main", CHEST: "sub", ABS: "main", BACK: "sub", LATS: "main" }, leaves);
    expect(colors.BICEPS).toBe(MAIN_COLOR);
    expect(colors.CHEST).toBe(SUB_COLOR);
    expect(colors.ABS).toBe(MAIN_COLOR);
    expect(colors.CORE).toBe(MAIN_COLOR); // obliques follow the abs when CORE isn't offered
    expect(colors.UPPER_BACK).toBe(SUB_COLOR);
    expect(colors.LOWER_BACK).toBe(SUB_COLOR);
    expect(colors.LATS).toBe(MAIN_COLOR); // primary wins over the BACK alias
    expect(colors.CALVES).toBeUndefined();
  });

  it("separates taps from drags and clamps the tilt, zoom and view target", () => {
    expect(isTap(2, -3)).toBe(true);
    expect(isTap(12, 0)).toBe(false);
    expect(clampPitch(2)).toBe(0.5);
    expect(clampPitch(-2)).toBe(-0.5);
    expect(clampZoom(0.2)).toBe(MIN_ZOOM);
    expect(clampZoom(99)).toBe(MAX_ZOOM);
    expect(clampTargetY(1.5, MIN_ZOOM)).toBe(MODEL_HEIGHT / 2);
    expect(clampTargetY(5, 2)).toBeLessThan(MODEL_HEIGHT);
    expect(clampTargetY(-1, 2)).toBeGreaterThan(0);
  });
});
