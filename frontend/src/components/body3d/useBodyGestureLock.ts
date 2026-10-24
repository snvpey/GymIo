import { create } from "zustand";

/**
 * Set while a finger is on a 3D body view. On iOS the 3D view's JS gesture (PanResponder) does
 * not stop the native gestures around it: the parent ScrollView kept scrolling and the root tabs
 * kept paging while the user was turning or zooming the body. Screens that host a 3D view read
 * this flag to switch off `scrollEnabled` / `swipeEnabled` for the duration of the touch.
 */
interface BodyGestureLockState {
  locked: boolean;
  lock: () => void;
  unlock: () => void;
}

export const useBodyGestureLock = create<BodyGestureLockState>((set) => ({
  locked: false,
  lock: () => set({ locked: true }),
  unlock: () => set({ locked: false }),
}));
