import { FeedItem, PublicProfile, SessionComment, ViewerRelation } from "@/services/socialService";
import { formatDecimal } from "@/utils/format";
import i18n from "@/i18n";
import { exerciseDisplayName } from "@/i18n/catalogNames";

export interface PublicProfileSections {
  sessions: boolean;
  records: boolean;
  muscles: boolean;
}

/**
 * Which blocks the public profile screen shows. Nothing while the content is locked (private
 * profile, viewer not an accepted follower). Then a block appears only when its owner chose to
 * show it (the field is not null): an absent item is hidden, never displayed as 0. A real 0 (no
 * completed session yet) is shown as such.
 */
export function publicProfileSections(profile: PublicProfile): PublicProfileSections {
  if (!profile.contentVisible) {
    return { sessions: false, records: false, muscles: false };
  }
  return {
    sessions: profile.completedSessions !== null && profile.completedSessions !== undefined,
    records: Array.isArray(profile.records),
    muscles: Array.isArray(profile.musclesLast30Days),
  };
}

/** Estimated 1RM, French format, at most one decimal: "102,5 kg". */
export function formatOneRepMax(kg: number): string {
  return `${formatDecimal(Math.round(kg * 10) / 10)} ${i18n.t("units.kg")}`;
}

export type FollowAction = "follow" | "cancelRequest" | "unfollow";

/** The follow button of a profile (GYM-166): none on one's own profile. */
export function followActionFor(relation: ViewerRelation): { action: FollowAction; labelKey: string } | null {
  switch (relation) {
    case "SELF":
      return null;
    case "REQUESTED":
      return { action: "cancelRequest", labelKey: "social.requestSent" };
    case "FOLLOWING":
      return { action: "unfollow", labelKey: "social.following" };
    default:
      return { action: "follow", labelKey: "social.follow" };
  }
}

/** "1 h 05", "45 min", "< 1 min". */
export function formatSessionDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 1) return "< 1 min";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours} ${i18n.t("units.hour")} ${String(rest).padStart(2, "0")}` : `${minutes} ${i18n.t("units.min")}`;
}

export interface FeedStat {
  key: "duration" | "sets" | "volume";
  labelKey: string;
  value: string;
}

/**
 * Figures shown on a feed card (GYM-167). An unknown duration or volume is left out, never shown
 * as 0. The sets count is always known (a session with no set shows 0 sets, which is true).
 */
export function feedStats(item: FeedItem): FeedStat[] {
  const stats: FeedStat[] = [];
  if (item.durationSeconds !== null && item.durationSeconds !== undefined) {
    stats.push({ key: "duration", labelKey: "social.feedDuration", value: formatSessionDuration(item.durationSeconds) });
  }
  stats.push({ key: "sets", labelKey: "social.feedSets", value: String(item.setsCount) });
  if (item.externalVolumeKg !== null && item.externalVolumeKg !== undefined) {
    stats.push({ key: "volume", labelKey: "social.feedVolume", value: `${formatDecimal(Math.round(item.externalVolumeKg))} ${i18n.t("units.kg")}` });
  }
  return stats;
}

/**
 * Names of the records broken in a feed session, in the app's language (GYM-190). The backend
 * sends French names and, in the same order, the exercise codes; an exercise without code
 * (user-created) or an older backend without codes keeps the name it sent.
 */
export function feedRecordNames(item: FeedItem): string[] {
  return item.recordsBroken.map((name, index) => exerciseDisplayName(item.recordsBrokenCodes?.[index], name));
}

export type CommentAction = "delete" | "report" | "blockAuthor";

/**
 * What the viewer may do with a comment (GYM-168): delete their own or any comment on their own
 * session; report and block the author of anyone else's comment.
 */
export function commentActions(comment: SessionComment): CommentAction[] {
  const actions: CommentAction[] = [];
  if (comment.canDelete) actions.push("delete");
  if (!comment.mine) actions.push("report", "blockAuthor");
  return actions;
}
