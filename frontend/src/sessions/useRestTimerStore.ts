import { create } from "zustand";
import * as Haptics from "expo-haptics";
import i18n from "@/i18n";
import { cancelRestEndNotification, scheduleRestEndNotification } from "@/sessions/restNotifications";

/**
 * Rest timer between two series (BESOIN section 27, KAN-61).
 *
 * Lives in a global store, not in SessionScreen state, so it keeps running whatever screen or tab
 * is on top ("indépendant du composant visuel actuellement affiché") and never blocks navigation.
 * The end time is stored as an absolute timestamp: the remaining time is always recomputed from
 * the clock, so a JS thread paused in the background can't make it drift. The "time's up" signal
 * while the app is backgrounded/killed is the local notification scheduled with the OS.
 */

export const REST_EXTEND_STEP_SECONDS = 15;

/** Whole seconds left before `endsAt`, never negative. Rounded up so "0:00" only shows at the end. */
export function remainingRestSeconds(endsAt: number | null, now: number): number {
  if (endsAt == null) return 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** m:ss for the countdown. */
export function formatRest(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface RestTimerState {
  endsAt: number | null;
  /** Total length of the current rest, extensions included - drives the progress bar. */
  durationSeconds: number;
  exerciseName: string | null;
  notificationId: string | null;
  start: (durationSeconds: number, exerciseName: string) => void;
  extend: (seconds?: number) => void;
  skip: () => void;
}

// Bumped on every start/extend/skip so a notification whose scheduling resolves after the timer
// was already changed gets cancelled instead of firing at a stale time.
let generation = 0;
let finishTimeout: ReturnType<typeof setTimeout> | null = null;

function clearFinishTimeout(): void {
  if (finishTimeout) clearTimeout(finishTimeout);
  finishTimeout = null;
}

export const useRestTimerStore = create<RestTimerState>((set, get) => {
  const schedule = (endsAt: number, exerciseName: string) => {
    const myGeneration = ++generation;

    // Foreground end-of-rest: haptic + clear the card. In the background the JS timer may not run
    // on time, which is fine: the OS notification covers it, and the countdown reads 0 on return.
    clearFinishTimeout();
    finishTimeout = setTimeout(() => {
      if (generation !== myGeneration) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      set({ endsAt: null, notificationId: null, exerciseName: null, durationSeconds: 0 });
    }, Math.max(0, endsAt - Date.now()));

    scheduleRestEndNotification(
      endsAt,
      i18n.t("session.restTimerNotificationTitle"),
      i18n.t("session.restTimerNotificationBody", { exercise: exerciseName }),
    ).then((id) => {
      if (!id) return;
      if (generation !== myGeneration) {
        cancelRestEndNotification(id);
        return;
      }
      set({ notificationId: id });
    });
  };

  const cancelCurrentNotification = () => {
    const { notificationId } = get();
    if (notificationId) cancelRestEndNotification(notificationId);
  };

  return {
    endsAt: null,
    durationSeconds: 0,
    exerciseName: null,
    notificationId: null,

    start: (durationSeconds, exerciseName) => {
      if (!(durationSeconds > 0)) return;
      cancelCurrentNotification();
      const endsAt = Date.now() + durationSeconds * 1000;
      set({ endsAt, durationSeconds, exerciseName, notificationId: null });
      schedule(endsAt, exerciseName);
    },

    extend: (seconds = REST_EXTEND_STEP_SECONDS) => {
      const { endsAt, durationSeconds, exerciseName } = get();
      if (endsAt == null || remainingRestSeconds(endsAt, Date.now()) === 0) return;
      cancelCurrentNotification();
      const nextEndsAt = endsAt + seconds * 1000;
      set({ endsAt: nextEndsAt, durationSeconds: durationSeconds + seconds, notificationId: null });
      schedule(nextEndsAt, exerciseName ?? "");
    },

    skip: () => {
      generation++;
      clearFinishTimeout();
      cancelCurrentNotification();
      set({ endsAt: null, durationSeconds: 0, exerciseName: null, notificationId: null });
    },
  };
});
