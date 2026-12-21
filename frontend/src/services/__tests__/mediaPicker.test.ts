// GYM-225: the uploaded file name follows the real content, so the backend stores and serves a
// JPEG re-encoded from a HEIC library photo as .jpg.
jest.mock("expo-image-picker", () => ({
  getMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

import * as ImagePicker from "expo-image-picker";
import { pickImageFromLibrary } from "../mediaPicker";

const launch = ImagePicker.launchImageLibraryAsync as jest.Mock;

function asset(fields: Record<string, unknown>) {
  return { canceled: false, assets: [{ uri: "file:///cache/ABC.jpg", ...fields }] };
}

describe("pickImageFromLibrary", () => {
  it("renames a HEIC original handed back as JPEG", async () => {
    launch.mockResolvedValue(asset({ fileName: "IMG_0001.HEIC", mimeType: "image/jpeg" }));
    expect(await pickImageFromLibrary()).toEqual({
      kind: "picked",
      media: { uri: "file:///cache/ABC.jpg", fileName: "IMG_0001.jpg", mimeType: "image/jpeg", fileSize: undefined },
    });
  });

  it("keeps a HEIC file that really is HEIC, and a .jpeg name for a JPEG", async () => {
    launch.mockResolvedValue(asset({ fileName: "IMG_0002.HEIC", mimeType: "image/heic" }));
    expect(await pickImageFromLibrary()).toMatchObject({ media: { fileName: "IMG_0002.HEIC" } });
    launch.mockResolvedValue(asset({ fileName: "photo.jpeg", mimeType: "image/jpeg" }));
    expect(await pickImageFromLibrary()).toMatchObject({ media: { fileName: "photo.jpeg" } });
  });

  it("takes the name from the uri when the picker gives none", async () => {
    launch.mockResolvedValue(asset({ fileName: null, mimeType: undefined }));
    expect(await pickImageFromLibrary()).toMatchObject({ media: { fileName: "ABC.jpg", mimeType: "image/jpeg" } });
  });
});
