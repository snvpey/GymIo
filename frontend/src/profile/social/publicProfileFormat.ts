import { FeedItem, PublicBadge, PublicProfile, PublicWeek, SessionComment, ViewerRelation } from "@/services/socialService";
import type { WeekProgress } from "@/performance/progress/weeklyProgress";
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

// GYM-210: profile of a friend (header counts, tabs, « ... » menu).

export type ProfileTab = "posts" | "activities" | "evolution" | "badges";

/**
 * Tabs of a profile. None while the content is locked: a private profile not followed shows only
 * photo, name and Suivre. Activités is always there once visible (the API answers with an empty
 * list to a viewer who does not follow). Évolution appears when its owner shows something in it
 * (12-week chart, sessions count, records or muscles), Badges when the badges are shown.
 * Posts (GYM-219) come first: the API sends the posts the viewer may read (all of them to a
 * follower, the public ones to anyone else), an empty list otherwise.
 */
export function profileTabs(profile: PublicProfile): ProfileTab[] {
  if (!profile.contentVisible) return [];
  const tabs: ProfileTab[] = ["posts", "activities"];
  const sections = publicProfileSections(profile);
  if (Array.isArray(profile.evolution) || sections.sessions || sections.records || sections.muscles) {
    tabs.push("evolution");
  }
  if (Array.isArray(profile.badges)) tabs.push("badges");
  return tabs;
}

/** Follower and follow counts of the header, null when locked or not sent (never shown as 0). */
export function followCounts(profile: PublicProfile): { followers: number; following: number } | null {
  if (!profile.contentVisible) return null;
  if (typeof profile.followers !== "number" || typeof profile.following !== "number") return null;
  return { followers: profile.followers, following: profile.following };
}

/** The weeks of the Évolution tab in the shape of the Progrès chart; no volume, ever. */
export function evolutionWeeks(evolution: PublicWeek[]): WeekProgress[] {
  return evolution.map((week) => ({
    weekStart: week.weekStart,
    sessions: week.sessions,
    durationSeconds: week.durationSeconds,
    volumeKg: null,
  }));
}

/**
 * Sessions and duration over the weeks of the Évolution tab. Only weeks with data count; with no
 * week of data at all, both are null (shown as "Pas de donnée", never 0).
 */
export function evolutionTotals(evolution: PublicWeek[]): { sessions: number | null; durationSeconds: number | null } {
  const known = evolution.filter((week) => week.sessions !== null);
  if (known.length === 0) return { sessions: null, durationSeconds: null };
  return {
    sessions: known.reduce((sum, week) => sum + (week.sessions ?? 0), 0),
    durationSeconds: known.reduce((sum, week) => sum + (week.durationSeconds ?? 0), 0),
  };
}

const BADGE_CATEGORY_ORDER = ["WORKOUT_COUNT", "STREAK_WEEKS", "EXERCISE_VARIETY", "STRENGTH_VOLUME"];

/** The highest badge of each category, in a fixed order. Body tracking is dropped even if sent. */
export function highestBadges(badges: PublicBadge[]): PublicBadge[] {
  const best = new Map<string, PublicBadge>();
  for (const badge of badges) {
    if (!BADGE_CATEGORY_ORDER.includes(badge.category)) continue;
    const current = best.get(badge.category);
    if (!current || badge.threshold > current.threshold) best.set(badge.category, badge);
  }
  return BADGE_CATEGORY_ORDER.flatMap((category) => (best.has(category) ? [best.get(category)!] : []));
}

export type ProfileMenuAction = "report" | "block";

/** The « ... » menu of a profile: nothing on one's own profile. */
export function profileMenuActions(relation: ViewerRelation): ProfileMenuAction[] {
  return relation === "SELF" ? [] : ["report", "block"];
}
