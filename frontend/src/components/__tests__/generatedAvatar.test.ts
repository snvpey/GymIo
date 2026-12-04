import { decodeGeneratedAvatar, encodeGeneratedAvatar, faceFor } from "../avatar/generatedAvatar";

describe("generated avatars", () => {
  it("round-trips through the stored avatarUrl, seeds with colons included", () => {
    const stored = encodeGeneratedAvatar({ seed: "Alex: le retour", variant: 42 });
    expect(stored).toBe("gymio-avatar:42:Alex: le retour");
    expect(decodeGeneratedAvatar(stored)).toEqual({ seed: "Alex: le retour", variant: 42 });
  });

  it("ignores uploaded photos and malformed values", () => {
    expect(decodeGeneratedAvatar("/api/media/files/abc.jpg")).toBeNull();
    expect(decodeGeneratedAvatar("gymio-avatar:abc:Alex")).toBeNull();
    expect(decodeGeneratedAvatar(null)).toBeNull();
  });

  it("draws the same face for the same seed and variant, on every device", () => {
    expect(faceFor({ seed: "Alex", variant: 3 })).toEqual(faceFor({ seed: "  alex ", variant: 3 }));
  });

  it("gives different faces across variants", () => {
    const faces = new Set(Array.from({ length: 12 }, (_, variant) => JSON.stringify(faceFor({ seed: "Alex", variant }))));
    expect(faces.size).toBeGreaterThan(6);
  });
});
