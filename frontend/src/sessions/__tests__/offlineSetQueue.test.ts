import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { QueryClient } from "@tanstack/react-query";

jest.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
      clear: () => store.clear(),
    },
  };
});
jest.mock("@react-native-community/netinfo", () => require("@react-native-community/netinfo/jest/netinfo-mock.js"));
jest.mock("@/services/sessionService", () => ({
  sessionService: { createSet: jest.fn(), updateSet: jest.fn(), deleteSet: jest.fn() },
}));

import { ApiError } from "@/services/apiClient";
import { sessionService } from "@/services/sessionService";
import {
  isRetryableError,
  mergeSetsWithQueue,
  upgradeLegacyActions,
  useOfflineQueueStore,
  type PendingAction,
} from "@/sessions/offlineSetQueue";

const createSet = jest.mocked(sessionService.createSet);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function resetStore() {
  useOfflineQueueStore.setState({ actions: [], rejected: [], hydrated: true });
}

describe("offlineSetQueue (KAN-60)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetStore();
  });

  it("freezes a clientRequestId and performedAt when a set is queued", () => {
    useOfflineQueueStore.getState().enqueueCreate("s1", "se1", { repetitions: 10 });

    const [action] = useOfflineQueueStore.getState().actions;
    expect(action.type).toBe("create");
    if (action.type !== "create") return;
    expect(action.input.clientRequestId).toMatch(UUID_PATTERN);
    expect(action.input.performedAt).toBe(action.createdAt);
  });

  it("keeps the same clientRequestId and performedAt when a queued set is edited", () => {
    const store = useOfflineQueueStore.getState();
    const localId = store.enqueueCreate("s1", "se1", { repetitions: 10 });
    const before = useOfflineQueueStore.getState().actions[0];

    useOfflineQueueStore.getState().patchOrEnqueueUpdate(localId, "s1", { repetitions: 12 });

    const after = useOfflineQueueStore.getState().actions[0];
    if (before.type !== "create" || after.type !== "create") throw new Error("expected create actions");
    expect(after.input.repetitions).toBe(12);
    expect(after.input.clientRequestId).toBe(before.input.clientRequestId);
    expect(after.input.performedAt).toBe(before.input.performedAt);
  });

  it("sets aside a set the backend refuses for good and keeps replaying the rest", async () => {
    const store = useOfflineQueueStore.getState();
    store.enqueueCreate("s1", "se1", { repetitions: 10 });
    store.enqueueCreate("s2", "se2", { repetitions: 8 });
    createSet
      .mockRejectedValueOnce(new ApiError({ status: 422, errorCode: "session.not-in-progress" }))
      .mockResolvedValueOnce({ id: "server-id" } as Awaited<ReturnType<typeof sessionService.createSet>>);

    await useOfflineQueueStore.getState().flush(new QueryClient());

    const state = useOfflineQueueStore.getState();
    expect(createSet).toHaveBeenCalledTimes(2);
    expect(state.actions).toHaveLength(0);
    expect(state.rejected).toHaveLength(1);
    expect(state.rejected[0].errorCode).toBe("session.not-in-progress");
  });

  it("stops and keeps everything queued when the network is still down", async () => {
    const store = useOfflineQueueStore.getState();
    store.enqueueCreate("s1", "se1", { repetitions: 10 });
    store.enqueueCreate("s1", "se1", { repetitions: 8 });
    createSet.mockRejectedValueOnce(new TypeError("Network request failed"));

    await useOfflineQueueStore.getState().flush(new QueryClient());

    const state = useOfflineQueueStore.getState();
    expect(createSet).toHaveBeenCalledTimes(1);
    expect(state.actions).toHaveLength(2);
    expect(state.rejected).toHaveLength(0);
  });

  it("classifies retryable errors", () => {
    expect(isRetryableError(new TypeError("offline"))).toBe(true);
    expect(isRetryableError(new ApiError({ status: 503 }))).toBe(true);
    expect(isRetryableError(new ApiError({ status: 401 }))).toBe(true);
    expect(isRetryableError(new ApiError({ status: 422 }))).toBe(false);
    expect(isRetryableError(new ApiError({ status: 400 }))).toBe(false);
  });

  it("upgrades queue entries persisted before clientRequestId existed", () => {
    const legacy: PendingAction[] = [
      {
        type: "create",
        localId: "local-1",
        sessionId: "s1",
        sessionExerciseId: "se1",
        input: { repetitions: 10 },
        createdAt: "2026-10-19T10:00:00.000Z",
      },
    ];

    const [upgraded] = upgradeLegacyActions(legacy);

    if (upgraded.type !== "create") throw new Error("expected create action");
    expect(upgraded.input.clientRequestId).toMatch(UUID_PATTERN);
    expect(upgraded.input.performedAt).toBe("2026-10-19T10:00:00.000Z");
  });

  it("shows the equipment of a queued set before it is synced (KAN-49)", () => {
    const actions: PendingAction[] = [
      {
        type: "create",
        localId: "local-1",
        sessionId: "s1",
        sessionExerciseId: "se1",
        input: { repetitions: 10, externalLoadKg: 20, equipment: "DUMBBELL", equipmentCount: 2 },
        createdAt: "2026-10-20T10:00:00.000Z",
      },
    ];

    const [row] = mergeSetsWithQueue([], actions, "se1");

    expect(row.equipment).toBe("DUMBBELL");
    expect(row.equipmentCount).toBe(2);
  });
});
