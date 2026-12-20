import { CommonActions, createNavigationContainerRef } from "@react-navigation/native";
import type { WorkoutsIntent } from "@/workouts/workoutsSections";

/**
 * Lets components rendered OUTSIDE the navigator tree (the WorkoutInProgressBanner floats above
 * MainTabs, as a sibling, not a screen) still trigger navigation - the standard react-navigation
 * pattern for this ("navigating without the navigation prop"). Dispatched via CommonActions
 * rather than `navigationRef.navigate(...)` directly - with no global RootParamList declared,
 * that method's overloads type as unusable (`never`) outside a typed screen.
 */
export const navigationRef = createNavigationContainerRef();

export function navigateToSession(sessionId: string): void {
  if (navigationRef.isReady()) {
    navigationRef.dispatch(CommonActions.navigate({ name: "Workouts", params: { openSessionId: sessionId } }));
  }
}

/** GYM-149: empty states point to the Workouts tab (optionally straight to a section or mode). */
export function navigateToWorkouts(intent?: WorkoutsIntent): void {
  if (navigationRef.isReady()) {
    navigationRef.dispatch(CommonActions.navigate({ name: "Workouts", params: intent ? { intent } : undefined }));
  }
}

/** Same pattern as navigateToSession, used by the exercise detail view's "Voir mes performances"
 * button (item 10) — jumps to the Performance tab's Évolution sub-tab pre-loaded for that exercise. */
export function navigateToExercisePerformance(exerciseId: string, exerciseName: string): void {
  if (navigationRef.isReady()) {
    navigationRef.dispatch(
      CommonActions.navigate({ name: "Performance", params: { openExerciseId: exerciseId, openExerciseName: exerciseName } }),
    );
  }
}

/** GYM-193: the theme preview opens Home, then goes back to the Profile tab (still on Réglages). */
export function navigateToTab(name: "Home" | "Profile"): void {
  if (navigationRef.isReady()) {
    navigationRef.dispatch(CommonActions.navigate({ name }));
  }
}
