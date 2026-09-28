import { create } from "zustand";

/**
 * Cross-screen awareness of "is a workout session currently running" - independent of whatever
 * screen/tab is on top, so the WorkoutInProgressBanner (Figma "Workout In Progress Banner", shown
 * at the top of the Workouts list) can render no matter where the user navigated to after
 * starting a session. Only tracks a session THIS app instance started (no server rehydration on
 * cold start yet - a deliberate v1 scope cut, see WorkoutsScreen for where `start`/`clear` fire).
 */
interface ActiveSessionState {
  sessionId: string | null;
  workoutName: string | null;
  startedAt: string | null;
  /** Hidden by the banner's swipe/close gesture, without stopping the session itself. */
  dismissed: boolean;
  /** True while SessionScreen itself is the thing on screen - the banner is redundant there. */
  viewing: boolean;
  start: (sessionId: string, workoutName: string, startedAt: string) => void;
  clear: () => void;
  dismiss: () => void;
  setViewing: (viewing: boolean) => void;
}

export const useActiveSessionStore = create<ActiveSessionState>((set) => ({
  sessionId: null,
  workoutName: null,
  startedAt: null,
  dismissed: false,
  viewing: false,
  start: (sessionId, workoutName, startedAt) => set({ sessionId, workoutName, startedAt, dismissed: false }),
  clear: () => set({ sessionId: null, workoutName: null, startedAt: null, dismissed: false }),
  dismiss: () => set({ dismissed: true }),
  setViewing: (viewing) => set({ viewing }),
}));
