import { apiClient } from "./apiClient";
import { PickedMedia } from "./mediaPicker";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api";
// The backend returns a relative path (e.g. "/api/media/files/<uuid>.jpg") - resolve it against
// the API's origin (strip the trailing "/api") so <Image>/<Video> elements get an absolute URL.
const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, "");

export function resolveMediaUrl(url: string): string {
  if (/^https?:\/\//.test(url)) return url;
  return `${API_ORIGIN}${url}`;
}

interface MediaUploadResult {
  url: string;
}

export const mediaService = {
  upload: async (media: PickedMedia): Promise<string> => {
    const form = new FormData();
    // React Native's FormData accepts this { uri, name, type } shape for a file part - it isn't a
    // real Blob/File, but RN's networking layer streams the file from `uri` when it sees this shape.
    form.append("file", { uri: media.uri, name: media.fileName, type: media.mimeType } as unknown as Blob);
    const result = await apiClient.uploadFile<MediaUploadResult>("/media/uploads", form);
    return resolveMediaUrl(result.url);
  },
};
