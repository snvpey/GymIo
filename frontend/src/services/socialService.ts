import { apiClient } from "./apiClient";
import { resolveOptionalMediaUrl } from "./mediaService";

/**
 * Public profile (GYM-165, épique Social). Private by default: a private profile only shows the
 * user name and the avatar. Weight and measurements are never part of a public profile.
 */
export interface PublicProfileSettings {
  publicProfile: boolean;
  showSessions: boolean;
  showRecords: boolean;
  showMuscles: boolean;
}

export interface ProfileSummary {
  username: string;
  avatarUrl: string | null;
}

export interface PublicRecord {
  exerciseCode: string;
  exerciseName: string;
  estimatedOneRepMaxKg: number;
  achievedAt: string;
}

export interface PublicMuscle {
  muscleCode: string;
  muscleName: string;
  setsCount: number;
}

/** null on an item means "not shown by its owner", never 0. */
export interface PublicProfile {
  username: string;
  avatarUrl: string | null;
  publicProfile: boolean;
  completedSessions: number | null;
  records: PublicRecord[] | null;
  musclesLast30Days: PublicMuscle[] | null;
}

/** Same rule as the backend: shorter queries find nothing, so they are not even sent. */
export const SEARCH_MIN_LENGTH = 2;

export const DEFAULT_PUBLIC_PROFILE_SETTINGS: PublicProfileSettings = {
  publicProfile: false,
  showSessions: false,
  showRecords: false,
  showMuscles: false,
};

export const socialService = {
  getSettings: () => apiClient.get<PublicProfileSettings>("/users/me/public-profile"),
  updateSettings: (settings: PublicProfileSettings) =>
    apiClient.put<PublicProfileSettings>("/users/me/public-profile", settings),
  search: async (query: string): Promise<ProfileSummary[]> => {
    const trimmed = query.trim();
    if (trimmed.length < SEARCH_MIN_LENGTH) return [];
    const results = await apiClient.get<ProfileSummary[]>(`/profiles/search?q=${encodeURIComponent(trimmed)}`);
    return results.map((profile) => ({ ...profile, avatarUrl: resolveOptionalMediaUrl(profile.avatarUrl) }));
  },
  // The user name is free text: query string, never the path.
  getProfile: (username: string) =>
    apiClient
      .get<PublicProfile>(`/profiles/by-username?username=${encodeURIComponent(username)}`)
      .then((profile) => ({ ...profile, avatarUrl: resolveOptionalMediaUrl(profile.avatarUrl) })),
};
