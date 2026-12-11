import { PublicProfile, ViewerRelation } from "@/services/socialService";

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
  return `${kg.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg`;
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
