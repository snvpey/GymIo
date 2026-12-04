/**
 * Generated avatars (GYM-125, avatar picker): a face drawn from a seed (the display name at the
 * time of picking) and a variant number. Stored in the profile's avatarUrl as
 * "gymio-avatar:<variant>:<seed>" - the backend keeps non-local values as they are, so no upload
 * and no new column are needed, and the same face renders on every device.
 */
export const GENERATED_AVATAR_PREFIX = "gymio-avatar:";

export interface GeneratedAvatarSpec {
  seed: string;
  variant: number;
}

export interface AvatarFace {
  background: string;
  skin: string;
  ink: string;
  eyes: "dot" | "line" | "wide" | "wink";
  mouth: "smile" | "flat" | "open" | "grin";
  accessory: "none" | "headband" | "cap" | "glasses";
  accent: string;
}

// Muted, grayscale-friendly backgrounds: the app stays mostly black and white (PRODUCT.md).
const BACKGROUNDS = ["#E8E6E1", "#D6D9DE", "#2C2C2E", "#C9CED6", "#EFE7DA", "#3A3A3C", "#DDE5DD", "#E9DFE3"];
const SKINS = ["#F2D3B3", "#E0B48C", "#C68E63", "#8D5A3B", "#5E3B26", "#F6E0C8"];
const ACCENTS = ["#1C1C1E", "#FF453A", "#F2F2F2", "#8E8E93", "#30D158", "#FF9F0A"];
const EYES: AvatarFace["eyes"][] = ["dot", "line", "wide", "wink"];
const MOUTHS: AvatarFace["mouth"][] = ["smile", "flat", "open", "grin"];
const ACCESSORIES: AvatarFace["accessory"][] = ["none", "headband", "cap", "glasses", "none", "headband"];

/** FNV-1a 32-bit: small, stable across platforms, good enough to spread faces. */
function hash(input: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

function pick<T>(list: readonly T[], value: number): T {
  return list[value % list.length];
}

export function faceFor({ seed, variant }: GeneratedAvatarSpec): AvatarFace {
  const base = hash(`${seed.trim().toLowerCase()}#${variant}`);
  const background = pick(BACKGROUNDS, base);
  const darkBackground = background === "#2C2C2E" || background === "#3A3A3C";
  return {
    background,
    skin: pick(SKINS, base >>> 3),
    ink: "#1C1C1E",
    eyes: pick(EYES, base >>> 7),
    mouth: pick(MOUTHS, base >>> 11),
    accessory: pick(ACCESSORIES, base >>> 15),
    accent: darkBackground ? pick(ACCENTS.filter((c) => c !== "#1C1C1E"), base >>> 19) : pick(ACCENTS, base >>> 19),
  };
}

export function encodeGeneratedAvatar({ seed, variant }: GeneratedAvatarSpec): string {
  return `${GENERATED_AVATAR_PREFIX}${variant}:${seed}`;
}

export function decodeGeneratedAvatar(value: string | null | undefined): GeneratedAvatarSpec | null {
  if (!value || !value.startsWith(GENERATED_AVATAR_PREFIX)) return null;
  const rest = value.slice(GENERATED_AVATAR_PREFIX.length);
  const separator = rest.indexOf(":");
  if (separator < 0) return null;
  const variant = Number.parseInt(rest.slice(0, separator), 10);
  if (Number.isNaN(variant)) return null;
  return { variant, seed: rest.slice(separator + 1) };
}
