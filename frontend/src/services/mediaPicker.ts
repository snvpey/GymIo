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
  const fileName = asset.fileName ?? asset.uri.split("/").pop() ?? `upload-${Date.now()}`;
  const mimeType = asset.mimeType ?? guessMimeType(fileName);
  return { uri: asset.uri, fileName, mimeType };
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
