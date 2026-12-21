import { Platform } from "react-native";
import { ApiError, apiClient } from "./apiClient";
import { PickedMedia } from "./mediaPicker";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api";
// The backend returns a relative path (e.g. "/api/media/files/<uuid>.jpg") - resolve it against
// the API's origin (strip the trailing "/api") so <Image>/<Video> elements get an absolute URL.
const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, "");

export function resolveMediaUrl(url: string): string {
  // Absolute URLs, and generated avatars ("gymio-avatar:...", drawn on the device), stay as they are.
  if (/^https?:\/\//.test(url) || url.startsWith("gymio-avatar:")) return url;
  return `${API_ORIGIN}${url}`;
}

// KAN-107: user media comes back from the API as a relative, signed, time-limited path
// ("/api/media/files/<uuid>.jpg?exp=...&sig=..."); catalogue media stays an absolute external URL.
// Services run every media field through this so screens always get an absolute URL. The backend
// keeps the same signed URL for a whole day, so the device image cache (keyed by URL) stays warm
// and a URL already cached keeps rendering offline.
export function resolveOptionalMediaUrl(url: string | null | undefined): string | null {
  return url ? resolveMediaUrl(url) : null;
}

interface MediaUploadResult {
  url: string;
}

export const mediaService = {
  upload: async (media: PickedMedia): Promise<string> => {
    const form = new FormData();
    if (Platform.OS === "web") {
      // Browser (PWA): the picker hands back a blob:/data: URL, and the browser's FormData needs a
      // real Blob - the { uri, name, type } object below would be sent as the text
      // "[object Object]" and the upload always failed on the web (GYM-125).
      const blob = await (await fetch(media.uri)).blob();
      form.append("file", blob, media.fileName);
    } else {
      // React Native's FormData accepts this { uri, name, type } shape for a file part - it isn't a
      // real Blob/File, but RN's networking layer streams the file from `uri` when it sees this shape.
      form.append("file", { uri: media.uri, name: media.fileName, type: media.mimeType } as unknown as Blob);
    }
    const result = await apiClient.uploadFile<MediaUploadResult>("/media/uploads", form);
    return resolveMediaUrl(result.url);
  },
};

/**
 * GYM-225: i18n key of the message to show when an upload fails, or null to keep the screen's own
 * generic message. The backend's errorCode and HTTP status are logged too, so a failure seen on the
 * iPhone can be told apart (unreachable server, refused format, file too large, storage error).
 */
export function mediaUploadErrorKey(error: unknown): string | null {
  if (!(error instanceof ApiError)) {
    // fetch rejects (TypeError "Network request failed") when the server can't be reached at all:
    // wrong EXPO_PUBLIC_API_BASE_URL, phone not on the same Wi-Fi, back stopped or asleep.
    console.warn("[media] upload failed before reaching the server", error);
    return "media.uploadNetwork";
  }
  const { errorCode, status } = error.problem;
  console.warn("[media] upload refused", { status, errorCode });
  if (errorCode === "media.unsupported-type" || errorCode === "media.missing-extension") return "media.uploadUnsupported";
  if (errorCode === "media.empty-file") return "media.uploadEmpty";
  if (status === 413) return "media.uploadTooLarge";
  if (status !== undefined && status >= 500) return "media.uploadServer";
  return null;
}
