/** How a followers or follows count changed (GYM-214): nothing at all when it did not change. */
export type FollowChange = { direction: "up" | "down"; amount: number } | null;

export function followChange(change: number | null | undefined): FollowChange {
  if (change === null || change === undefined || !Number.isFinite(change) || change === 0) return null;
  return change > 0 ? { direction: "up", amount: change } : { direction: "down", amount: -change };
}
