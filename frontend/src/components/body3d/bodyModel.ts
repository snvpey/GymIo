import { BODY_MODEL_MESHES, BODY_MODEL_POSITION_UNIT } from "./bodyModelData";
import type { Sex } from "@/services/userService";

// Decoding, coloring and selection helpers for the Blender-generated body model
// (tools/body-model/v2). No three.js here, so the logic stays testable in Jest without a GL context.

export const BODY_MESH_KEY = "BODY";

/**
 * Which mannequin to draw (GYM-155). Both models have exactly the same groups and codes, only the
 * shape changes. It follows the answer to "Quel sexe correspond le mieux à ton corps ?"; with
 * "Je préfère ne pas préciser" or no answer, the person picks it in Profil ({@code choice},
 * male by default, the model the app always had).
 */
export type BodyVariant = "male" | "female";

export function resolveBodyVariant(sex: Sex | null | undefined, choice: BodyVariant = "male"): BodyVariant {
  if (sex === "FEMALE") return "female";
  if (sex === "MALE") return "male";
  return choice;
}

type RawMeshes = typeof BODY_MODEL_MESHES;

/** The female data (about 1.4 MB) is only evaluated the first time a female body is drawn. */
function modelData(variant: BodyVariant): { meshes: RawMeshes; unit: number } {
  if (variant === "female") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const female = require("./femaleBodyModelData") as typeof import("./femaleBodyModelData");
    return { meshes: female.BODY_MODEL_MESHES, unit: female.BODY_MODEL_POSITION_UNIT };
  }
  return { meshes: BODY_MODEL_MESHES, unit: BODY_MODEL_POSITION_UNIT };
}

/** Muscle codes present in the 3D model (every mesh except the neutral body). */
export const MODEL_MUSCLE_CODES = Object.keys(BODY_MODEL_MESHES).filter((key) => key !== BODY_MESH_KEY);

/** Fixed app colors: primary = red, secondary = orange (same values as the former 2D map). */
export const MAIN_COLOR = "#FF3B30";
export const SUB_COLOR = "#FF9500";
/** Unselected muscle and neutral body grays: the muscles stay a bit lighter so the groups read. */
export const MUSCLE_COLOR = "#A1A1A6";
export const BODY_COLOR = "#6C6C72";

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_LOOKUP = (() => {
  const table = new Uint8Array(128);
  for (let i = 0; i < BASE64_ALPHABET.length; i++) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

/** Plain base64 decoder: avoids relying on atob/Buffer, whose availability differs per platform. */
export function decodeBase64(input: string): ArrayBuffer {
  const clean = input.replace(/=+$/, "");
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let byteIndex = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = BASE64_LOOKUP[clean.charCodeAt(i)];
    const b = BASE64_LOOKUP[clean.charCodeAt(i + 1)];
    const c = i + 2 < clean.length ? BASE64_LOOKUP[clean.charCodeAt(i + 2)] : 0;
    const d = i + 3 < clean.length ? BASE64_LOOKUP[clean.charCodeAt(i + 3)] : 0;
    const chunk = (a << 18) | (b << 12) | (c << 6) | d;
    if (byteIndex < bytes.length) bytes[byteIndex++] = (chunk >> 16) & 0xff;
    if (byteIndex < bytes.length) bytes[byteIndex++] = (chunk >> 8) & 0xff;
    if (byteIndex < bytes.length) bytes[byteIndex++] = chunk & 0xff;
  }
  return bytes.buffer;
}

export interface DecodedMesh {
  /** x, y, z in meters (three.js frame: Y up, facing +Z). */
  positions: Float32Array;
  /** Unit normals computed on the whole body in Blender, so there is no shading seam between groups. */
  normals: Float32Array;
  /**
   * Brightness factor per vertex as an RGB triplet (1 = normal): a darker rim follows every
   * border between two muscle groups. It multiplies the group color, so the rim stays visible
   * whether the muscle is gray, red or orange.
   */
  shade: Float32Array;
  indices: Uint16Array;
}

const decodedCache = new Map<string, DecodedMesh>();

/** Decodes one group of the model (cached: several views share the same typed arrays). */
export function decodeMesh(key: string, variant: BodyVariant = "male"): DecodedMesh | null {
  const cacheKey = `${variant}:${key}`;
  const cached = decodedCache.get(cacheKey);
  if (cached) return cached;
  const { meshes, unit } = modelData(variant);
  const raw = meshes[key];
  if (!raw) return null;
  const packedPositions = new Int16Array(decodeBase64(raw.positions));
  const positions = new Float32Array(packedPositions.length);
  for (let i = 0; i < packedPositions.length; i++) positions[i] = packedPositions[i] * unit;
  const packedNormals = new Int8Array(decodeBase64(raw.normals));
  const normals = new Float32Array(packedNormals.length);
  for (let i = 0; i < packedNormals.length; i++) normals[i] = packedNormals[i] / 127;
  const packedShade = new Uint8Array(decodeBase64(raw.shade));
  const shade = new Float32Array(packedShade.length * 3);
  for (let i = 0; i < packedShade.length; i++) {
    // The factor is meant on screen (sRGB); three.js multiplies vertex colors in linear space,
    // where the same rim would look much paler, hence the gamma.
    const value = Math.pow(packedShade[i] / 255, 2.2);
    shade[i * 3] = value;
    shade[i * 3 + 1] = value;
    shade[i * 3 + 2] = value;
  }
  const mesh = { positions, normals, shade, indices: new Uint16Array(decodeBase64(raw.indices)) };
  decodedCache.set(cacheKey, mesh);
  return mesh;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return "#" + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
}

/** Linear blend between two hex colors, ratio clamped to [0, 1]. */
export function mixColor(from: string, to: string, ratio: number): string {
  const t = Math.max(0, Math.min(1, ratio));
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return rgbToHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}

/**
 * Heatmap colors per muscle from a value per code (e.g. 30-day weighted volume): the busiest
 * muscle gets {@code hot}, the others are blended from {@code cold} proportionally. Muscles with
 * no value are left out, so the view keeps its neutral muscle color for them.
 */
export function heatmapColors(
  values: Record<string, number>,
  cold: string,
  hot: string,
): Record<string, string> {
  const max = Math.max(0, ...Object.values(values));
  if (max <= 0) return {};
  const colors: Record<string, string> = {};
  for (const [code, value] of Object.entries(values)) {
    if (value > 0) {
      // Never fully cold: a worked muscle must stay visibly different from an untouched one.
      colors[code] = mixColor(cold, hot, 0.25 + 0.75 * (value / max));
    }
  }
  return colors;
}

// ---------------------------------------------------------------- selection

export type MuscleSelectionState = "none" | "main" | "sub";

/** Tap cycle on a muscle: none -> main (primary, red) -> sub (secondary, orange) -> none. */
export function nextSelectionState(state: MuscleSelectionState | undefined): MuscleSelectionState {
  if (!state || state === "none") return "main";
  if (state === "main") return "sub";
  return "none";
}

/**
 * Backend muscles that have no zone of their own on the model but cover several zones: the
 * generic BACK code (still used by imported exercises) is shown on the three back groups.
 */
const DISPLAY_ALIASES: Record<string, string[]> = {
  BACK: ["UPPER_BACK", "LATS", "LOWER_BACK"],
};

/**
 * Zones whose own code is not always offered (CORE is a top-level muscle, so the leaf-only
 * selectors don't list it): a tap there selects the closest muscle that is offered instead.
 */
const TAP_FALLBACKS: Record<string, string> = {
  CORE: "ABS",
};

/**
 * Which backend muscle code a tap on a model zone selects, given the codes the screen offers.
 * Returns null when the zone maps to nothing selectable (neutral body, or not offered).
 */
export function selectableCodeForZone(zone: string, selectable: ReadonlySet<string>): string | null {
  if (zone === BODY_MESH_KEY) return null;
  if (selectable.has(zone)) return zone;
  const fallback = TAP_FALLBACKS[zone];
  return fallback && selectable.has(fallback) ? fallback : null;
}

/**
 * Color of every model zone for a selection (code -> state). A zone takes the state of the code
 * a tap on it would select, plus any alias covering it (BACK); primary always wins over secondary.
 */
export function selectionColors(
  selection: Record<string, MuscleSelectionState>,
  selectable: ReadonlySet<string>,
): Record<string, string> {
  const rank: Record<MuscleSelectionState, number> = { none: 0, sub: 1, main: 2 };
  const best: Record<string, MuscleSelectionState> = {};
  const raise = (zone: string, state: MuscleSelectionState | undefined) => {
    if (!state || state === "none") return;
    if (rank[state] > rank[best[zone] ?? "none"]) best[zone] = state;
  };
  for (const zone of MODEL_MUSCLE_CODES) {
    raise(zone, selection[zone]);
    const tapCode = selectableCodeForZone(zone, selectable);
    if (tapCode) raise(zone, selection[tapCode]);
  }
  for (const [alias, zones] of Object.entries(DISPLAY_ALIASES)) {
    for (const zone of zones) raise(zone, selection[alias]);
  }
  const colors: Record<string, string> = {};
  for (const [zone, state] of Object.entries(best)) {
    colors[zone] = state === "main" ? MAIN_COLOR : SUB_COLOR;
  }
  return colors;
}

// ---------------------------------------------------------------- gestures and camera

/** Tap vs drag: a gesture shorter than this (in points) is a tap that selects a muscle. */
export const TAP_SLOP = 6;

export function isTap(dx: number, dy: number): boolean {
  return Math.abs(dx) < TAP_SLOP && Math.abs(dy) < TAP_SLOP;
}

/** Keeps the body readable: a small tilt only, never upside down. */
export function clampPitch(pitch: number): number {
  return Math.max(-0.5, Math.min(0.5, pitch));
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

export function clampZoom(zoom: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

/** Model height in the app frame (meters): the camera target can move from the feet to the head. */
export const MODEL_HEIGHT = 1.8;

/** Vertical camera target: stays on the body; at zoom 1 the whole body is framed, so it is centered. */
export function clampTargetY(y: number, zoom: number): number {
  if (zoom <= MIN_ZOOM + 1e-3) return MODEL_HEIGHT / 2;
  return Math.max(0.12, Math.min(MODEL_HEIGHT - 0.08, y));
}
