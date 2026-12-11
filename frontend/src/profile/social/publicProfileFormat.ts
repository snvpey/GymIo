import { PublicProfile } from "@/services/socialService";

export interface PublicProfileSections {
  sessions: boolean;
  records: boolean;
  muscles: boolean;
}

/**
 * Which blocks the public profile screen shows. A block appears only when its owner chose to show
 * it (the field is not null): an absent item is hidden, never displayed as 0. A real 0 (a public
 * profile with no completed session yet) is shown as such.
 */
export function publicProfileSections(profile: PublicProfile): PublicProfileSections {
  if (!profile.publicProfile) {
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
