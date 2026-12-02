import * as ImagePicker from "expo-image-picker";

/**
 * Thin wrapper around expo-image-picker for the two library pickers the app needs (item 6:
 * exercise photo + video/gif, item 7: profile avatar). Permission is always requested through
 * expo-image-picker's own OS-level prompt, which the user can refuse - if they do, these
 * functions resolve to `null` rather than throwing, so callers can just no-op on a denial
 * instead of needing their own error handling for "the user said no".
 */
export interface PickedMedia {
  uri: string;
  fileName: string;
  mimeType: string;
  /** Bytes, when the platform reports it (not always on the web). */
  fileSize?: number;
}

async function ensureLibraryPermission(): Promise<boolean> {
  const current = await ImagePicker.getMediaLibraryPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
  return requested.granted;
}

function toPickedMedia(result: ImagePicker.ImagePickerResult): PickedMedia | null {
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  const rawName = asset.fileName ?? asset.uri.split("/").pop() ?? "";
  const mimeType = asset.mimeType ?? guessMimeType(rawName);
  // The backend picks the format from the extension: on the web the "name" can be a data: URL
  // chunk with none, so rebuild one from the MIME type when it is missing.
  const fileName = /^[^/?#]+\.[a-z0-9]{2,5}$/i.test(rawName) ? rawName : `upload-${Date.now()}.${extensionFor(mimeType)}`;
  return { uri: asset.uri, fileName, mimeType, fileSize: asset.fileSize ?? undefined };
}

function extensionFor(mimeType: string): string {
  const subtype = mimeType.split("/")[1]?.toLowerCase() ?? "";
  if (subtype === "jpeg") return "jpg";
  if (subtype === "quicktime") return "mov";
  if (subtype === "x-m4v") return "m4v";
  return /^[a-z0-9]{2,5}$/.test(subtype) ? subtype : "jpg";
}

function guessMimeType(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase();
  switch (extension) {
    case "png":
      return "image/png";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "heic":
      return "image/heic";
    case "heif":
      return "image/heif";
    case "mp4":
      return "video/mp4";
    case "mov":
      return "video/quicktime";
    case "m4v":
      return "video/x-m4v";
    default:
      return "image/jpeg";
  }
}

/** Used for the profile avatar (item 7) and an exercise's photo (item 6). */
export async function pickImageFromLibrary(): Promise<PickedMedia | null> {
  const granted = await ensureLibraryPermission();
  if (!granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
  return toPickedMedia(result);
}

/** Used for an exercise's video/gif (item 6). GIFs come back through the "images" media type. */
export async function pickVideoOrGifFromLibrary(): Promise<PickedMedia | null> {
  const granted = await ensureLibraryPermission();
  if (!granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images", "videos"],
    quality: 0.8,
  });
  return toPickedMedia(result);
}

/** Outcome of an avatar pick: the photo, nothing (user backed out), or access refused. */
export type AvatarPickResult = { kind: "picked"; media: PickedMedia } | { kind: "cancelled" } | { kind: "denied" };

async function ensureCameraPermission(): Promise<boolean> {
  const current = await ImagePicker.getCameraPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const requested = await ImagePicker.requestCameraPermissionsAsync();
  return requested.granted;
}

/**
 * Profile photo from the library or the camera (GYM-125): square crop in the system editor, then
 * JPEG compression, so what gets uploaded is a small square image. Unlike the pickers above, a
 * refused permission is reported, so the screen can say how to allow it.
 */
export async function pickAvatar(source: "library" | "camera"): Promise<AvatarPickResult> {
  const granted = source === "camera" ? await ensureCameraPermission() : await ensureLibraryPermission();
  if (!granted) return { kind: "denied" };
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const media = toPickedMedia(result);
  return media ? { kind: "picked", media } : { kind: "cancelled" };
}
