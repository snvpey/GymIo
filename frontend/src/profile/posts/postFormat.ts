import {
  ARTICLE_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  Post,
  PostInput,
  PostType,
  PostVisibility,
  SUBTITLE_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from "@/services/postService";

/** What the composer holds while the user types (GYM-202). */
export interface PostDraft {
  type: PostType;
  title: string;
  subtitle: string;
  body: string;
  imageUrl: string | null;
  visibility: PostVisibility;
}

/** GYM-231: {@code visibility}, the account's default for a new post (FOLLOWERS when unknown). */
export function emptyDraft(type: PostType, visibility: PostVisibility = "FOLLOWERS"): PostDraft {
  return { type, title: "", subtitle: "", body: "", imageUrl: null, visibility };
}

/** GYM-231: PUBLIC only when the profile is public and its default for new posts is PUBLIC. */
export function defaultVisibility(settings: { publicProfile: boolean; defaultPostVisibility?: PostVisibility } | undefined): PostVisibility {
  return settings?.publicProfile && settings.defaultPostVisibility === "PUBLIC" ? "PUBLIC" : "FOLLOWERS";
}

export function draftFromPost(post: Post): PostDraft {
  return {
    type: post.type,
    title: post.title ?? "",
    subtitle: post.subtitle ?? "",
    body: post.body,
    imageUrl: post.imageUrl,
    visibility: post.visibility,
  };
}

/** Max length of the body for a type. */
export function bodyMaxLength(type: PostType): number {
  return type === "NOTE" ? NOTE_MAX_LENGTH : ARTICLE_MAX_LENGTH;
}

export type DraftProblem = "bodyRequired" | "bodyTooLong" | "titleRequired" | "titleTooLong" | "subtitleTooLong";

/** Same rules as the backend: a note needs a text, an article a title and a text. */
export function draftProblems(draft: PostDraft): DraftProblem[] {
  const problems: DraftProblem[] = [];
  const body = draft.body.trim();
  if (body.length === 0) problems.push("bodyRequired");
  if (body.length > bodyMaxLength(draft.type)) problems.push("bodyTooLong");
  if (draft.type === "ARTICLE") {
    const title = draft.title.trim();
    if (title.length === 0) problems.push("titleRequired");
    if (title.length > TITLE_MAX_LENGTH) problems.push("titleTooLong");
    if (draft.subtitle.trim().length > SUBTITLE_MAX_LENGTH) problems.push("subtitleTooLong");
  }
  return problems;
}

/**
 * What is sent to the API. A note never sends a title or subtitle; a PUBLIC choice falls back to
 * FOLLOWERS while the profile is private (the backend refuses it otherwise).
 */
export function draftToInput(draft: PostDraft, profileIsPublic: boolean): PostInput {
  const isArticle = draft.type === "ARTICLE";
  const subtitle = draft.subtitle.trim();
  return {
    type: draft.type,
    title: isArticle ? draft.title.trim() : null,
    subtitle: isArticle && subtitle.length > 0 ? subtitle : null,
    body: draft.body.trim(),
    imageUrl: draft.imageUrl,
    visibility: profileIsPublic ? draft.visibility : "FOLLOWERS",
  };
}

/** One line to list a post: the article title, or the start of the note. */
export function postHeadline(post: Pick<Post, "type" | "title" | "body">, maxLength = 80): string {
  const text = post.type === "ARTICLE" && post.title ? post.title : post.body.replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

export type PostAction = "edit" | "delete" | "report" | "blockAuthor";

/** The « ... » menu of a post: edit and delete one's own, report and block anyone else's. */
export function postActions(post: Pick<Post, "mine">): PostAction[] {
  return post.mine ? ["edit", "delete"] : ["report", "blockAuthor"];
}
