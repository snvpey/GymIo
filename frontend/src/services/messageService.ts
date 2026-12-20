import { apiClient } from "./apiClient";
import { resolveOptionalMediaUrl } from "./mediaService";
import type { ProfileSummary } from "./socialService";

/** GYM-203: a conversation as the viewer sees it. lastMessage is null before the first message. */
export interface Conversation {
  id: string;
  username: string;
  avatarUrl: string | null;
  lastMessage: string | null;
  lastMessageAt: string | null;
  lastMessageMine: boolean;
  unreadCount: number;
  /** Both accounts still follow each other: a message can be sent. */
  canSend: boolean;
}

export interface DirectMessage {
  id: string;
  body: string;
  createdAt: string;
  mine: boolean;
}

export interface ConversationMessages {
  conversation: Conversation;
  messages: DirectMessage[];
}

/** Same limit as the backend (direct_messages.body). */
export const MESSAGE_MAX_LENGTH = 1000;
export const CONVERSATIONS_KEY = ["messages", "conversations"] as const;
export const UNREAD_MESSAGES_KEY = ["messages", "unread"] as const;

const resolve = (conversation: Conversation): Conversation => ({
  ...conversation,
  avatarUrl: resolveOptionalMediaUrl(conversation.avatarUrl),
});

export const messageService = {
  conversations: () => apiClient.get<Conversation[]>("/messages/conversations").then((list) => list.map(resolve)),
  // The user name is free text: query string, never the path.
  open: (username: string) =>
    apiClient.post<Conversation>(`/messages/conversations?username=${encodeURIComponent(username)}`, {}).then(resolve),
  messages: (conversationId: string) =>
    apiClient
      .get<ConversationMessages>(`/messages/conversations/${conversationId}`)
      .then((result) => ({ ...result, conversation: resolve(result.conversation) })),
  send: (conversationId: string, body: string) =>
    apiClient.post<DirectMessage>(`/messages/conversations/${conversationId}/messages`, { body: body.trim() }),
  report: (messageId: string, reason?: string) =>
    apiClient.post<void>(`/messages/${messageId}/report`, { reason: reason ?? null }),
  unreadCount: () => apiClient.get<{ unreadCount: number }>("/messages/unread-count").then((r) => r.unreadCount),
};

/** Accounts that follow the user and are followed back: the only ones a conversation can start with. */
export function mutualFollows(following: ProfileSummary[], followers: ProfileSummary[]): ProfileSummary[] {
  const followerNames = new Set(followers.map((p) => p.username.toLowerCase()));
  return following
    .filter((p) => followerNames.has(p.username.toLowerCase()))
    .sort((a, b) => a.username.localeCompare(b.username));
}
