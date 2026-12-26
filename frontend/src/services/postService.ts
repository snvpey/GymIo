import { apiClient } from "./apiClient";
import { resolveOptionalMediaUrl } from "./mediaService";
import type { KudosState, SessionComment } from "./socialService";

/** GYM-202: a note (short text, optional image) or an article (title, subtitle, cover, body). */
export type PostType = "NOTE" | "ARTICLE";
/** FOLLOWERS: accepted followers (default). PUBLIC: anyone, only while the profile is public. */
export type PostVisibility = "FOLLOWERS" | "PUBLIC";

export interface Post {
  id: string;
  type: PostType;
  authorUsername: string;
  authorAvatarUrl: string | null;
  title: string | null;
  subtitle: string | null;
  body: string;
  imageUrl: string | null;
  visibility: PostVisibility;
  createdAt: string;
  /** null when never edited. */
  updatedAt: string | null;
  /** null for a note. */
  readingMinutes: number | null;
  /** The viewer wrote it: edit and delete instead of report and block. */
  mine: boolean;
  /** GYM-220: « Bravo » and comments, like a shared session. Absent on older backends. */
  kudosCount?: number;
  viewerGaveKudos?: boolean;
  commentsCount?: number;
  /**
   * GYM-222: reposts. canRepost: someone else's public post of a public profile, the only kind
   * that can be reposted. Absent on older backends (no button then).
   */
  repostsCount?: number;
  viewerReposted?: boolean;
  canRepost?: boolean;
  /** GYM-233: the author is a GymIo demo account (« Compte GymIo » badge). Absent on older backends. */
  authorDemo?: boolean;
}

/** GYM-222: answer of a repost or of taking it back. */
export interface RepostState {
  repostsCount: number;
  viewerReposted: boolean;
}

export interface PostInput {
  type: PostType;
  title: string | null;
  subtitle: string | null;
  body: string;
  imageUrl: string | null;
  visibility: PostVisibility;
}

export interface PostPage {
  content: Post[];
  number: number;
  last: boolean;
  totalElements: number;
}

export const NOTE_MAX_LENGTH = 500;
export const ARTICLE_MAX_LENGTH = 20000;
export const TITLE_MAX_LENGTH = 120;
export const SUBTITLE_MAX_LENGTH = 200;
export const POSTS_PAGE_SIZE = 20;
/** GYM-224: posts per page of « À découvrir » on Home. */
export const DISCOVER_PAGE_SIZE = 10;
export const DISCOVER_KEY = ["posts", "discover"];
/** GYM-235: query key prefix of the posts reposted by an account (Repartages tab). */
export const REPOSTED_BY_KEY = ["posts", "reposted-by"];

const resolve = (post: Post): Post => ({
  ...post,
  authorAvatarUrl: resolveOptionalMediaUrl(post.authorAvatarUrl),
  imageUrl: resolveOptionalMediaUrl(post.imageUrl),
});

export const postService = {
  create: (input: PostInput) => apiClient.post<Post>("/posts", input).then(resolve),
  update: (id: string, input: PostInput) => apiClient.put<Post>(`/posts/${id}`, input).then(resolve),
  remove: (id: string) => apiClient.delete<void>(`/posts/${id}`),
  get: (id: string) => apiClient.get<Post>(`/posts/${id}`).then(resolve),
  // The user name is free text: query string, never the path.
  byAuthor: (username: string, page = 0, size = POSTS_PAGE_SIZE) =>
    apiClient
      .get<PostPage>(`/posts/by-author?username=${encodeURIComponent(username)}&page=${page}&size=${size}`)
      .then((result) => ({ ...result, content: result.content.map(resolve) })),
  // GYM-224: « À découvrir » on Home, public posts of accounts the user does not follow.
  discover: (page = 0, size = DISCOVER_PAGE_SIZE) =>
    apiClient
      .get<PostPage>(`/posts/discover?page=${page}&size=${size}`)
      .then((result) => ({ ...result, content: result.content.map(resolve) })),
  // GYM-235: posts reposted by an account (Repartages tab), most recent repost first.
  repostedBy: (username: string, page = 0, size = POSTS_PAGE_SIZE) =>
    apiClient
      .get<PostPage>(`/posts/reposted-by?username=${encodeURIComponent(username)}&page=${page}&size=${size}`)
      .then((result) => ({ ...result, content: result.content.map(resolve) })),
  report: (id: string, reason?: string) => apiClient.post<void>(`/posts/${id}/report`, { reason: reason ?? null }),
  // GYM-222: repost into the feed of one's followers, or take it back.
  repost: (id: string) => apiClient.post<RepostState>(`/posts/${id}/repost`, {}),
  removeRepost: (id: string) => apiClient.delete<RepostState>(`/posts/${id}/repost`),
  // GYM-220: « Bravo », comments and comment reports, same answers as on a session.
  giveKudos: (id: string) => apiClient.post<KudosState>(`/posts/${id}/kudos`, {}),
  removeKudos: (id: string) => apiClient.delete<KudosState>(`/posts/${id}/kudos`),
  getComments: (id: string) =>
    apiClient
      .get<SessionComment[]>(`/posts/${id}/comments`)
      .then((comments) => comments.map((c) => ({ ...c, authorAvatarUrl: resolveOptionalMediaUrl(c.authorAvatarUrl) }))),
  addComment: (id: string, body: string) =>
    apiClient
      .post<SessionComment>(`/posts/${id}/comments`, { body: body.trim() })
      .then((c) => ({ ...c, authorAvatarUrl: resolveOptionalMediaUrl(c.authorAvatarUrl) })),
  deleteComment: (id: string, commentId: string) => apiClient.delete<void>(`/posts/${id}/comments/${commentId}`),
  reportComment: (id: string, commentId: string, reason?: string) =>
    apiClient.post<void>(`/posts/${id}/comments/${commentId}/report`, { reason: reason ?? null }),
};
