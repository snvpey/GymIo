import { apiClient } from "./apiClient";
import { resolveOptionalMediaUrl } from "./mediaService";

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
  report: (id: string, reason?: string) => apiClient.post<void>(`/posts/${id}/report`, { reason: reason ?? null }),
};
