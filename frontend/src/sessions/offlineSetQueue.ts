import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { ApiError } from "@/services/apiClient";
import { CreateSetInput, SetEntry, sessionService } from "@/services/sessionService";
import { onReconnect } from "@/network/useNetworkStatus";

const STORAGE_KEY = "gymio.offlineSetQueue.v1";
const LOCAL_ID_PREFIX = "local-";

export function isLocalSetId(id: string): boolean {
  return id.startsWith(LOCAL_ID_PREFIX);
}

interface PendingCreateAction {
  type: "create";
  localId: string;
  sessionId: string;
  sessionExerciseId: string;
  input: CreateSetInput;
  createdAt: string;
}
interface PendingUpdateAction {
  type: "update";
  setId: string;
  sessionId: string;
  input: CreateSetInput;
}
interface PendingDeleteAction {
  type: "delete";
  setId: string;
  sessionId: string;
}
type PendingAction = PendingCreateAction | PendingUpdateAction | PendingDeleteAction;

function generateLocalId(): string {
  // No uuid lib pulled in just for this - good enough uniqueness for a same-device, same-session
  // temporary id that only ever has to survive until the next successful sync.
  return `${LOCAL_ID_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

interface OfflineQueueState {
  actions: PendingAction[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  enqueueCreate: (sessionId: string, sessionExerciseId: string, input: CreateSetInput) => string;
  patchOrEnqueueUpdate: (id: string, sessionId: string, input: CreateSetInput) => void;
  removeOrEnqueueDelete: (id: string, sessionId: string) => void;
  flush: (queryClient: QueryClient) => Promise<void>;
}

async function persist(actions: PendingAction[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(actions));
  } catch {
    // Best-effort - worst case a set logged right before the app is killed mid-write doesn't
    // survive a restart, but nothing here should crash the session over a storage hiccup.
  }
}

let flushing = false;

export const useOfflineQueueStore = create<OfflineQueueState>((set, get) => ({
  actions: [],
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      set({ actions: raw ? (JSON.parse(raw) as PendingAction[]) : [], hydrated: true });
    } catch {
      set({ actions: [], hydrated: true });
    }
  },

  enqueueCreate: (sessionId, sessionExerciseId, input) => {
    const localId = generateLocalId();
    const action: PendingCreateAction = {
      type: "create",
      localId,
      sessionId,
      sessionExerciseId,
      input,
      createdAt: new Date().toISOString(),
    };
    const next = [...get().actions, action];
    set({ actions: next });
    persist(next);
    return localId;
  },

  // A set that only ever existed locally (still-queued "create") is edited by patching that same
  // queued action's input in place - the server has never seen it, so there is nothing to
  // "update" yet. A set the server already knows about gets its own queued "update" action
  // instead (replacing any earlier queued update for that same id - last edit before reconnect
  // wins).
  patchOrEnqueueUpdate: (id, sessionId, input) => {
    const current = get().actions;
    if (isLocalSetId(id)) {
      const next = current.map((a) => (a.type === "create" && a.localId === id ? { ...a, input } : a));
      set({ actions: next });
      persist(next);
      return;
    }
    const withoutPriorUpdate = current.filter((a) => !(a.type === "update" && a.setId === id));
    const next: PendingAction[] = [...withoutPriorUpdate, { type: "update", setId: id, sessionId, input }];
    set({ actions: next });
    persist(next);
  },

  // Deleting a still-local set just drops its queued "create" - again, the server never saw it.
  // Deleting an already-synced set drops any queued "update" for it (superseded) and queues a
  // "delete" instead.
  removeOrEnqueueDelete: (id, sessionId) => {
    const current = get().actions;
    if (isLocalSetId(id)) {
      const next = current.filter((a) => !(a.type === "create" && a.localId === id));
      set({ actions: next });
      persist(next);
      return;
    }
    const withoutPriorUpdate = current.filter((a) => !(a.type === "update" && a.setId === id));
    const next: PendingAction[] = [...withoutPriorUpdate, { type: "delete", setId: id, sessionId }];
    set({ actions: next });
    persist(next);
  },

  // Replays every queued action against the real API, in the order it was queued, then
  // invalidates each touched session so its screen refetches the server's canonical state
  // (swapping every optimistic local-* set for its real one). Stops at the first action that
  // still fails (e.g. connectivity dropped again mid-flush) rather than reordering around it, so
  // remaining actions stay queued for the next reconnect instead of silently being skipped.
  flush: async (queryClient) => {
    if (flushing) return;
    flushing = true;
    try {
      const remaining = [...get().actions];
      const touchedSessionIds = new Set<string>();
      let i = 0;
      for (; i < remaining.length; i++) {
        const action = remaining[i];
        try {
          if (action.type === "create") {
            await sessionService.createSet(action.sessionId, action.sessionExerciseId, action.input);
          } else if (action.type === "update") {
            await sessionService.updateSet(action.setId, action.input);
          } else {
            await sessionService.deleteSet(action.setId);
          }
          touchedSessionIds.add(action.sessionId);
        } catch (error) {
          // A 404 on update/delete means the set (or session) is already gone server-side for
          // some other reason - nothing left to reconcile, so drop it rather than retrying
          // forever. Any other error (most commonly: offline again) stops the flush here.
          if (error instanceof ApiError && error.problem.status === 404) {
            touchedSessionIds.add(action.sessionId);
            continue;
          }
          break;
        }
      }
      const stillPending = remaining.slice(i);
      set({ actions: stillPending });
      await persist(stillPending);
      touchedSessionIds.forEach((sessionId) => {
        queryClient.invalidateQueries({ queryKey: ["session", sessionId] });
      });
    } finally {
      flushing = false;
    }
  },
}));

/** Mounted once (App.tsx) - hydrates the persisted queue on cold start and flushes it both
 * immediately if already online (catches a session that was closed while offline and never got
 * to flush) and on every later offline -> online transition. */
export function useOfflineSyncManager(queryClient: QueryClient) {
  const hydrate = useOfflineQueueStore((s) => s.hydrate);
  const flush = useOfflineQueueStore((s) => s.flush);

  useEffect(() => {
    let cancelled = false;
    hydrate().then(() => {
      if (cancelled) return;
      NetInfo.fetch().then((state) => {
        if (!cancelled && state.isConnected && state.isInternetReachable !== false) {
          flush(queryClient);
        }
      });
    });
    const unsubscribe = onReconnect(() => flush(queryClient));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [queryClient, hydrate, flush]);
}

/**
 * Merges a session exercise's server-confirmed sets with whatever this exercise still has queued
 * offline, so SessionExerciseCard can render one consistent list regardless of connectivity:
 * queued creates appear as extra rows, queued updates overlay their new values onto the matching
 * row, and queued deletes hide their row - all without waiting for a server round-trip.
 */
export function mergeSetsWithQueue(sets: SetEntry[], actions: PendingAction[], sessionExerciseId: string): SetEntry[] {
  const deletedIds = new Set(actions.filter((a) => a.type === "delete").map((a) => (a as PendingDeleteAction).setId));
  const updatesById = new Map(
    actions.filter((a) => a.type === "update").map((a) => [(a as PendingUpdateAction).setId, (a as PendingUpdateAction).input]),
  );
  const creates = actions.filter(
    (a): a is PendingCreateAction => a.type === "create" && a.sessionExerciseId === sessionExerciseId,
  );

  const merged: SetEntry[] = sets.filter((s) => !deletedIds.has(s.id)).map((s) => {
    const override = updatesById.get(s.id);
    return override
      ? {
          ...s,
          externalLoadKg: override.externalLoadKg ?? null,
          repetitions: override.repetitions ?? null,
          durationSeconds: override.durationSeconds ?? null,
        }
      : s;
  });

  creates.forEach((action) => {
    merged.push({
      id: action.localId,
      orderIndex: merged.length,
      performedAt: action.createdAt,
      repetitions: action.input.repetitions ?? null,
      durationSeconds: action.input.durationSeconds ?? null,
      externalLoadKg: action.input.externalLoadKg ?? null,
      bodyWeightAtSetKg: null,
      estimatedTotalLoadKg: null,
      notes: action.input.notes ?? null,
    });
  });

  return merged;
}
