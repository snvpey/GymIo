import { apiClient } from "./apiClient";
import type { AchievementCategory } from "./achievementService";
import type { Post, PostVisibility } from "./postService";
import { resolveOptionalMediaUrl } from "./mediaService";

/**
 * Public profile (GYM-165, épique Social). GYM-231: public with sharing on for an account created
 * from 26/12/2026 (accounts created before keep their choice). A private profile only shows the
 * user name and the avatar. Weight and measurements are never part of a public profile.
 */
export interface PublicProfileSettings {
  publicProfile: boolean;
  showSessions: boolean;
  showRecords: boolean;
  showMuscles: boolean;
  /** GYM-167: a finished session goes to the followers' feed unless changed on the end screen. */
  shareSessionsByDefault: boolean;
  /**
   * GYM-231: visibility of a new note or article (PUBLIC for accounts created from 26/12/2026,
   * only while the profile is public). Absent on older backends.
   */
  defaultPostVisibility?: PostVisibility;
}

export interface ProfileSummary {
  username: string;
  avatarUrl: string | null;
  /** GYM-233: a GymIo demo account (« Compte GymIo » badge). Absent on older backends. */
  demo?: boolean;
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

/** GYM-210: one week of the Évolution tab. Null fields: a week before the account (no data, not 0). */
export interface PublicWeek {
  weekStart: string;
  sessions: number | null;
  durationSeconds: number | null;
}

/** GYM-210: an unlocked achievement shown on a profile (body tracking badges are never sent). */
export interface PublicBadge {
  code: string;
  category: AchievementCategory;
  tier: number;
  threshold: number;
}

/**
 * null on an item means "not shown by its owner", never 0. Without contentVisible (private
 * profile, viewer not an accepted follower) only the user name and the avatar are filled.
 * GYM-210 fields are optional: an older backend does not send them (absent, never 0).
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
  followers?: number | null;
  following?: number | null;
  evolution?: PublicWeek[] | null;
  badges?: PublicBadge[] | null;
  /** GYM-218: null when not written or while the content is locked. */
  bio?: string | null;
  /** GYM-235: « Bravo » received, null when the owner hides their sessions or the content is locked. */
  kudosReceived?: number | null;
  /** GYM-233: a GymIo demo account (« Compte GymIo » badge), sent even while the content is locked. */
  demo?: boolean;
  /** GYM-215: Fonte total, null while the content is locked or on an older backend. */
  fonte?: number | null;
}

/** GYM-224: an account suggested to follow (always a public profile). */
export interface ProfileSuggestion {
  username: string;
  avatarUrl: string | null;
  bio: string | null;
  /** GYM-233: a GymIo demo account (« Compte GymIo » badge). */
  demo?: boolean;
}

export const SUGGESTIONS_LIMIT = 10;

/** Same rule as the backend: shorter queries find nothing, so they are not even sent. */
/** GYM-214: followers and follows of the signed-in user, with their change over the last days. */
export interface FollowStats {
  followers: number;
  following: number;
  /** Accounts gained minus accounts lost over the last changeWindowDays days. */
  followersChange: number;
  followingChange: number;
  changeWindowDays: number;
  /** GYM-235: « Bravo » received from others on one's sessions and posts. */
  kudosReceived?: number | null;
}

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
  /** GYM-190: codes of recordsBroken, same order; null for an exercise without code. Absent on older backends. */
  recordsBrokenCodes?: (string | null)[];
  muscleCodes: string[];
  /** GYM-168 */
  kudosCount: number;
  viewerGaveKudos: boolean;
  commentsCount: number;
  /** The viewer's own session (shown in their feed so they can read and moderate its comments). */
  mine: boolean;
  /** GYM-208: photo taken at the end of the session, null without one. Absent on older backends. */
  photoUrl?: string | null;
}

/** Signed relative media paths of a feed session made absolute (avatar, session photo). */
function withResolvedFeedMedia(item: FeedItem): FeedItem {
  return { ...item, avatarUrl: resolveOptionalMediaUrl(item.avatarUrl), photoUrl: resolveOptionalMediaUrl(item.photoUrl) };
}

/** A comment as the viewer sees it (GYM-168). */
export interface SessionComment {
  id: string;
  authorUsername: string;
  authorAvatarUrl: string | null;
  body: string;
  createdAt: string;
  /** The viewer wrote it or owns the session. */
  canDelete: boolean;
  /** The viewer wrote it: no "report" on one's own comment. */
  mine: boolean;
}

export interface KudosState {
  kudosCount: number;
  viewerGaveKudos: boolean;
}

export const COMMENT_MAX_LENGTH = 500;

export interface FeedPage {
  content: FeedItem[];
  number: number;
  last: boolean;
  totalElements: number;
}

export const FEED_PAGE_SIZE = 20;

/**
 * GYM-201: one card of the home feed, a shared session or a note or article. GYM-222: REPOST is a
 * post reposted by an account followed, repostedBy its user name, at the time of the repost.
 */
export type HomeFeedItem =
  | { kind: "SESSION"; at: string; session: FeedItem; post: null; repostedBy?: null }
  | { kind: "POST"; at: string; session: null; post: Post; repostedBy?: null }
  | { kind: "REPOST"; at: string; session: null; post: Post; repostedBy: string };

/** GYM-201: nextBefore is the cursor of the next page, null on the last one. */
export interface HomeFeedPage {
  items: HomeFeedItem[];
  nextBefore: string | null;
}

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
  /** GYM-210: shared sessions of a profile (owner and accepted followers only, empty otherwise). */
  getActivities: (username: string, page = 0, size = FEED_PAGE_SIZE) =>
    apiClient
      .get<FeedPage>(`/profiles/activities?${byUsername(username)}&page=${page}&size=${size}`)
      .then((feed) => ({
        ...feed,
        content: feed.content.map(withResolvedFeedMedia),
      })),
  /** GYM-210: reports a profile, from the « ... » menu. */
  reportProfile: (username: string, reason?: string) =>
    apiClient.post<void>(`/profiles/report?${byUsername(username)}`, { reason: reason ?? null }),

  // GYM-166: follows, requests and blocks. A public account is followed at once (FOLLOWING), a
  // private one gets a request (REQUESTED).
  follow: (username: string) =>
    apiClient.post<{ relation: ViewerRelation }>(`/social/follows?${byUsername(username)}`, {}),
  /** Stops following, or cancels a request not accepted yet. */
  unfollow: (username: string) => apiClient.delete<void>(`/social/follows?${byUsername(username)}`),
  getFollowStats: () => apiClient.get<FollowStats>("/social/me/stats"),
  /** GYM-224: « Personnes à suivre » on Home. */
  getSuggestions: (limit = SUGGESTIONS_LIMIT) =>
    apiClient
      .get<ProfileSuggestion[]>(`/profiles/suggestions?limit=${limit}`)
      .then((profiles) => profiles.map((profile) => ({ ...profile, avatarUrl: resolveOptionalMediaUrl(profile.avatarUrl) }))),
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
      content: feed.content.map(withResolvedFeedMedia),
    })),
  // GYM-201: home feed, sessions and posts mixed, paged by a time cursor.
  getHomeFeed: (before: string | null, size = FEED_PAGE_SIZE) =>
    apiClient
      .get<HomeFeedPage>(`/social/home-feed?size=${size}${before ? `&before=${encodeURIComponent(before)}` : ""}`)
      .then((page) => ({
        ...page,
        items: page.items.map((item) =>
          item.kind === "SESSION"
            ? { ...item, session: withResolvedFeedMedia(item.session) }
            : {
                ...item,
                post: {
                  ...item.post,
                  authorAvatarUrl: resolveOptionalMediaUrl(item.post.authorAvatarUrl),
                  imageUrl: resolveOptionalMediaUrl(item.post.imageUrl),
                },
              },
        ),
      })),
  setSessionSharing: (sessionId: string, shared: boolean) =>
    apiClient.put<{ sessionId: string; shared: boolean }>(`/social/sessions/${sessionId}/sharing`, { shared }),

  // GYM-168: kudos, comments and reports on a shared session.
  giveKudos: (sessionId: string) => apiClient.post<KudosState>(`/social/sessions/${sessionId}/kudos`, {}),
  removeKudos: (sessionId: string) => apiClient.delete<KudosState>(`/social/sessions/${sessionId}/kudos`),
  getComments: (sessionId: string) =>
    apiClient
      .get<SessionComment[]>(`/social/sessions/${sessionId}/comments`)
      .then((comments) => comments.map((c) => ({ ...c, authorAvatarUrl: resolveOptionalMediaUrl(c.authorAvatarUrl) }))),
  addComment: (sessionId: string, body: string) =>
    apiClient
      .post<SessionComment>(`/social/sessions/${sessionId}/comments`, { body: body.trim() })
      .then((c) => ({ ...c, authorAvatarUrl: resolveOptionalMediaUrl(c.authorAvatarUrl) })),
  deleteComment: (sessionId: string, commentId: string) =>
    apiClient.delete<void>(`/social/sessions/${sessionId}/comments/${commentId}`),
  reportComment: (sessionId: string, commentId: string, reason?: string) =>
    apiClient.post<void>(`/social/sessions/${sessionId}/comments/${commentId}/report`, { reason: reason ?? null }),
};
