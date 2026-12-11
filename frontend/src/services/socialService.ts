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
  /** GYM-167: a finished session goes to the followers' feed unless changed on the end screen. */
  shareSessionsByDefault: boolean;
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

/** Where the signed-in user stands with a profile (GYM-166). */
export type ViewerRelation = "SELF" | "NONE" | "REQUESTED" | "FOLLOWING";

/**
 * null on an item means "not shown by its owner", never 0. Without contentVisible (private
 * profile, viewer not an accepted follower) only the user name and the avatar are filled.
 */
export interface PublicProfile {
  username: string;
  avatarUrl: string | null;
  publicProfile: boolean;
  contentVisible: boolean;
  relation: ViewerRelation;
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
  shareSessionsByDefault: false,
};

/**
 * A shared session in the activity feed (GYM-167). durationSeconds and externalVolumeKg are null
 * when unknown, never 0. No weight or measurement field exists.
 */
export interface FeedItem {
  sessionId: string;
  username: string;
  avatarUrl: string | null;
  workoutName: string;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
  setsCount: number;
  externalVolumeKg: number | null;
  recordsBroken: string[];
  muscleCodes: string[];
}

export interface FeedPage {
  content: FeedItem[];
  number: number;
  last: boolean;
  totalElements: number;
}

export const FEED_PAGE_SIZE = 20;

function withResolvedAvatars(profiles: ProfileSummary[]): ProfileSummary[] {
  return profiles.map((profile) => ({ ...profile, avatarUrl: resolveOptionalMediaUrl(profile.avatarUrl) }));
}

const byUsername = (username: string) => `username=${encodeURIComponent(username)}`;

export const socialService = {
  getSettings: () => apiClient.get<PublicProfileSettings>("/users/me/public-profile"),
  updateSettings: (settings: PublicProfileSettings) =>
    apiClient.put<PublicProfileSettings>("/users/me/public-profile", settings),
  search: async (query: string): Promise<ProfileSummary[]> => {
    const trimmed = query.trim();
    if (trimmed.length < SEARCH_MIN_LENGTH) return [];
    return withResolvedAvatars(await apiClient.get<ProfileSummary[]>(`/profiles/search?q=${encodeURIComponent(trimmed)}`));
  },
  // The user name is free text: query string, never the path.
  getProfile: (username: string) =>
    apiClient
      .get<PublicProfile>(`/profiles/by-username?${byUsername(username)}`)
      .then((profile) => ({ ...profile, avatarUrl: resolveOptionalMediaUrl(profile.avatarUrl) })),

  // GYM-166: follows, requests and blocks. A public account is followed at once (FOLLOWING), a
  // private one gets a request (REQUESTED).
  follow: (username: string) =>
    apiClient.post<{ relation: ViewerRelation }>(`/social/follows?${byUsername(username)}`, {}),
  /** Stops following, or cancels a request not accepted yet. */
  unfollow: (username: string) => apiClient.delete<void>(`/social/follows?${byUsername(username)}`),
  following: () => apiClient.get<ProfileSummary[]>("/social/following").then(withResolvedAvatars),
  followers: () => apiClient.get<ProfileSummary[]>("/social/followers").then(withResolvedAvatars),
  removeFollower: (username: string) => apiClient.delete<void>(`/social/followers?${byUsername(username)}`),
  pendingRequests: () => apiClient.get<ProfileSummary[]>("/social/follow-requests").then(withResolvedAvatars),
  acceptRequest: (username: string) =>
    apiClient.post<void>(`/social/follow-requests/accept?${byUsername(username)}`, {}),
  declineRequest: (username: string) =>
    apiClient.post<void>(`/social/follow-requests/decline?${byUsername(username)}`, {}),
  blocked: () => apiClient.get<ProfileSummary[]>("/social/blocks").then(withResolvedAvatars),
  block: (username: string) => apiClient.post<void>(`/social/blocks?${byUsername(username)}`, {}),
  unblock: (username: string) => apiClient.delete<void>(`/social/blocks?${byUsername(username)}`),

  // GYM-167: activity feed and sharing of one's own finished session.
  getFeed: (page = 0, size = FEED_PAGE_SIZE) =>
    apiClient.get<FeedPage>(`/social/feed?page=${page}&size=${size}`).then((feed) => ({
      ...feed,
      content: feed.content.map((item) => ({ ...item, avatarUrl: resolveOptionalMediaUrl(item.avatarUrl) })),
    })),
  setSessionSharing: (sessionId: string, shared: boolean) =>
    apiClient.put<{ sessionId: string; shared: boolean }>(`/social/sessions/${sessionId}/sharing`, { shared }),
};
