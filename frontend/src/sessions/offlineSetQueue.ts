import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { ApiError } from "@/services/apiClient";
import { CreateSetInput, SetEntry, sessionService } from "@/services/sessionService";
import { onReconnect } from "@/network/useNetworkStatus";

const STORAGE_KEY = "gymio.offlineSetQueue.v1";
const REJECTED_STORAGE_KEY = "gymio.offlineSetQueue.rejected.v1";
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
export type PendingAction = PendingCreateAction | PendingUpdateAction | PendingDeleteAction;

/** RFC 4122 v4 UUID - the backend parses clientRequestId as a java.util.UUID. Uses
 * crypto.randomUUID when the runtime has it, otherwise a Math.random fallback: the id only has to
 * be unique among this user's sets for one session exercise. */
export function generateClientRequestId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** HTTP statuses where replaying the same request later can still succeed. Anything else in the
 * 4xx range is a final answer from the backend (e.g. 422 session.not-in-progress). */
const RETRYABLE_STATUSES = new Set<number>([401, 408, 429]);

export function isRetryableError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true; // network failure, no response at all
  const status = error.problem.status;
  if (status === undefined) return true;
  if (status >= 500) return true;
  return RETRYABLE_STATUSES.has(status);
}

function generateLocalId(): string {
  // No uuid lib pulled in just for this - good enough uniqueness for a same-device, same-session
  // temporary id that only ever has to survive until the next successful sync.
  return `${LOCAL_ID_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** An action the backend refused for good during a flush. Kept (and persisted) instead of being
 * dropped so the user's input is never silently lost - a future screen can show these. */
export interface RejectedAction {
  action: PendingAction;
  errorCode: string | null;
  status: number | null;
  rejectedAt: string;
}

interface OfflineQueueState {
  actions: PendingAction[];
  rejected: RejectedAction[];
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

async function persistRejected(rejected: RejectedAction[]): Promise<void> {
  try {
    await AsyncStorage.setItem(REJECTED_STORAGE_KEY, JSON.stringify(rejected));
  } catch {
    // Same best-effort rule as persist() above.
  }
}

/** Editing a still-queued set replaces its values but must keep the id and time fixed when it
 * was first logged, otherwise a replay after a lost response would no longer be recognised. */
function keepCreateIdentity(previous: CreateSetInput, next: CreateSetInput): CreateSetInput {
  return { ...next, clientRequestId: previous.clientRequestId, performedAt: previous.performedAt };
}

/** Queue entries persisted before KAN-60 have no clientRequestId/performedAt: give them one now,
 * using the time the set was originally logged. */
export function upgradeLegacyActions(actions: PendingAction[]): PendingAction[] {
  return actions.map((a) => {
    if (a.type !== "create" || a.input.clientRequestId) return a;
    return {
      ...a,
      input: { ...a.input, clientRequestId: generateClientRequestId(), performedAt: a.input.performedAt ?? a.createdAt },
    };
  });
}

let flushing = false;

export const useOfflineQueueStore = create<OfflineQueueState>((set, get) => ({
  actions: [],
  rejected: [],
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    let actions: PendingAction[] = [];
    let rejected: RejectedAction[] = [];
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      actions = raw ? upgradeLegacyActions(JSON.parse(raw) as PendingAction[]) : [];
    } catch {
      actions = [];
    }
    try {
      const rawRejected = await AsyncStorage.getItem(REJECTED_STORAGE_KEY);
      rejected = rawRejected ? (JSON.parse(rawRejected) as RejectedAction[]) : [];
    } catch {
      rejected = [];
    }
    set({ actions, rejected, hydrated: true });
  },

  enqueueCreate: (sessionId, sessionExerciseId, input) => {
    const localId = generateLocalId();
    const createdAt = new Date().toISOString();
    const action: PendingCreateAction = {
      type: "create",
      localId,
      sessionId,
      sessionExerciseId,
      // Frozen here, at the moment the set is logged: same id and same time on every replay.
      input: { ...input, clientRequestId: generateClientRequestId(), performedAt: createdAt },
      createdAt,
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
      const next = current.map((a) =>
        a.type === "create" && a.localId === id ? { ...a, input: keepCreateIdentity(a.input, input) } : a,
      );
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
      const newlyRejected: RejectedAction[] = [];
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
          // Any other final refusal (e.g. 422 session.not-in-progress because the session was
          // ended from another device) would block every later action forever if we stopped
          // here. Set it aside instead and keep replaying the rest.
          if (!isRetryableError(error)) {
            const problem = (error as ApiError).problem;
            newlyRejected.push({
              action,
              errorCode: problem.errorCode ?? null,
              status: problem.status ?? null,
              rejectedAt: new Date().toISOString(),
            });
            touchedSessionIds.add(action.sessionId);
            continue;
          }
          break;
        }
      }
      const stillPending = remaining.slice(i);
      set({ actions: stillPending });
      await persist(stillPending);
      if (newlyRejected.length > 0) {
        const rejected = [...get().rejected, ...newlyRejected];
        set({ rejected });
        await persistRejected(rejected);
      }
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
          // PUT replaces the whole set on the backend, equipment included (KAN-49).
          equipment: override.equipment ?? null,
          equipmentCount: override.equipmentCount ?? null,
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
      equipment: action.input.equipment ?? null,
      equipmentCount: action.input.equipmentCount ?? null,
    });
  });

  return merged;
}
