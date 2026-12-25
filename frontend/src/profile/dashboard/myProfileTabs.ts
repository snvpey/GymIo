import type { WeekProgress } from "@/performance/progress/weeklyProgress";

export type MyProfileTab = "progress" | "sessions" | "posts" | "reposts";

/**
 * Tabs of one's own profile (GYM-234), in this order: Progrès, Séances, Posts, Repartages.
 * - Progrès: hidden once known to be empty (no session in the 12 weeks); kept while loading so
 *   the tabs do not jump when the data arrives.
 * - Séances: hidden once known that nothing was shared.
 * - Posts: always there, it holds « Publier ».
 * - Repartages (GYM-235): only once known that something was reposted. Most accounts have none,
 *   so it is not shown while loading (it comes last, nothing jumps when it appears).
 * undefined means "still loading".
 */
export function myProfileTabs({
  weeks,
  sharedSessions,
  reposts,
}: {
  weeks: WeekProgress[] | undefined;
  sharedSessions: number | undefined;
  reposts?: number | undefined;
}): MyProfileTab[] {
  const tabs: MyProfileTab[] = [];
  if (weeks === undefined || weeks.some((week) => (week.sessions ?? 0) > 0)) tabs.push("progress");
  if (sharedSessions === undefined || sharedSessions > 0) tabs.push("sessions");
  tabs.push("posts");
  if (reposts !== undefined && reposts > 0) tabs.push("reposts");
  return tabs;
}

/** Full name when known, otherwise the user name. */
export function profileDisplayName(profile: { displayName: string; firstName: string | null; lastName: string | null }): string {
  const fullName = [profile.firstName, profile.lastName]
    .map((part) => part?.trim() ?? "")
    .filter((part) => part !== "")
    .join(" ");
  return fullName || profile.displayName;
}
