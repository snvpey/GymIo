import { QueryClient } from "@tanstack/react-query";
import { userService } from "./userService";
import { workoutService } from "./workoutService";

/**
 * Warms the cache right after sign-in (GYM-123), so the main tabs open on data instead of a
 * skeleton on a first connection, when nothing is cached yet. Keys and fetchers must stay the
 * same as the screens' own queries (ProfileHomeScreen, WorkoutsScreen), or the screens would just
 * fetch again. Failures are ignored: each screen still loads on its own. The exercise catalog is on
 * the phone (GYM-198) and its sections read it directly (GYM-206), nothing to warm there.
 */
export function prefetchMainData(queryClient: QueryClient): void {
  queryClient.prefetchQuery({ queryKey: ["profile"], queryFn: userService.getProfile }).catch(() => {});
  queryClient.prefetchQuery({ queryKey: ["workouts"], queryFn: workoutService.list }).catch(() => {});
}
