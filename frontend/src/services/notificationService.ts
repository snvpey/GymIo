import { apiClient } from "./apiClient";
import { resolveOptionalMediaUrl } from "./mediaService";

/** GYM-200: kinds of in-app notification. Mentions do not exist yet. */
export type ActivityNotificationType = "FOLLOWED" | "FOLLOW_REQUEST" | "KUDOS" | "COMMENT";

export interface ActivityNotification {
  type: ActivityNotificationType;
  actorUsername: string;
  actorAvatarUrl: string | null;
  at: string;
  /** KUDOS and COMMENT: the shared session concerned. */
  sessionId: string | null;
  /** COMMENT: start of the comment. */
  excerpt: string | null;
  unread: boolean;
}

export interface ActivityNotifications {
  items: ActivityNotification[];
  unreadCount: number;
}

export const NOTIFICATIONS_KEY = ["notifications"] as const;
export const UNREAD_NOTIFICATIONS_KEY = ["notifications", "unread"] as const;

export const notificationService = {
  list: () =>
    apiClient.get<ActivityNotifications>("/notifications").then((result) => ({
      ...result,
      items: result.items.map((item) => ({ ...item, actorAvatarUrl: resolveOptionalMediaUrl(item.actorAvatarUrl) })),
    })),
  unreadCount: () => apiClient.get<{ unreadCount: number }>("/notifications/unread-count").then((r) => r.unreadCount),
  markSeen: () => apiClient.post<void>("/notifications/seen", {}),
};

/** Badge text: nothing at 0, "9+" above 9. */
export function unreadBadge(count: number | undefined): string | null {
  if (!count || count <= 0) return null;
  return count > 9 ? "9+" : String(count);
}
