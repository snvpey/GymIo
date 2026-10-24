import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: "success" },
}));

let mockNextId = 0;
const mockSchedule = jest.fn(async (_endsAt: number, _title: string, _body: string): Promise<string | null> => `notif-${++mockNextId}`);
const mockCancel = jest.fn(async (_id: string) => undefined);
jest.mock("@/sessions/restNotifications", () => ({
  scheduleRestEndNotification: (endsAt: number, title: string, body: string) => mockSchedule(endsAt, title, body),
  cancelRestEndNotification: (id: string) => mockCancel(id),
}));

import * as Haptics from "expo-haptics";
import { formatRest, remainingRestSeconds, useRestTimerStore } from "@/sessions/useRestTimerStore";

const flush = () => new Promise<void>((resolve) => jest.requireActual<typeof import("timers")>("timers").setImmediate(resolve));

describe("rest timer helpers", () => {
  it("rounds remaining time up and never goes negative", () => {
    expect(remainingRestSeconds(null, 0)).toBe(0);
    expect(remainingRestSeconds(10_000, 0)).toBe(10);
    expect(remainingRestSeconds(10_000, 9_001)).toBe(1);
    expect(remainingRestSeconds(10_000, 10_000)).toBe(0);
    expect(remainingRestSeconds(10_000, 20_000)).toBe(0);
  });

  it("formats as m:ss", () => {
    expect(formatRest(0)).toBe("0:00");
    expect(formatRest(9)).toBe("0:09");
    expect(formatRest(90)).toBe("1:30");
    expect(formatRest(605)).toBe("10:05");
  });
});

describe("useRestTimerStore", () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["setImmediate"] });
    jest.setSystemTime(1_000_000);
    mockSchedule.mockClear();
    mockCancel.mockClear();
    (Haptics.notificationAsync as jest.Mock).mockClear();
    useRestTimerStore.getState().skip();
    mockCancel.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("starts with an absolute end time and schedules a notification at that time", async () => {
    useRestTimerStore.getState().start(90, "Squat");
    await flush();

    const state = useRestTimerStore.getState();
    expect(state.endsAt).toBe(1_000_000 + 90_000);
    expect(state.durationSeconds).toBe(90);
    expect(state.exerciseName).toBe("Squat");
    expect(mockSchedule).toHaveBeenCalledTimes(1);
    expect(mockSchedule.mock.calls[0][0]).toBe(1_090_000);
    expect(mockSchedule.mock.calls[0][2]).toContain("Squat");
    expect(state.notificationId).toBe(`notif-${mockNextId}`);
  });

  it("ignores a missing or zero rest", () => {
    useRestTimerStore.getState().start(0, "Squat");
    useRestTimerStore.getState().start(-5, "Squat");
    expect(useRestTimerStore.getState().endsAt).toBeNull();
    expect(mockSchedule).not.toHaveBeenCalled();
  });

  it("extend pushes the end time and reschedules the notification", async () => {
    useRestTimerStore.getState().start(60, "Squat");
    await flush();
    const firstId = useRestTimerStore.getState().notificationId;

    useRestTimerStore.getState().extend(15);
    await flush();

    const state = useRestTimerStore.getState();
    expect(state.endsAt).toBe(1_000_000 + 75_000);
    expect(state.durationSeconds).toBe(75);
    expect(mockCancel).toHaveBeenCalledWith(firstId!);
    expect(mockSchedule).toHaveBeenCalledTimes(2);
    expect(mockSchedule.mock.calls[1][0]).toBe(1_075_000);
  });

  it("skip clears the timer and cancels the notification", async () => {
    useRestTimerStore.getState().start(60, "Squat");
    await flush();
    const id = useRestTimerStore.getState().notificationId;

    useRestTimerStore.getState().skip();

    expect(useRestTimerStore.getState().endsAt).toBeNull();
    expect(mockCancel).toHaveBeenCalledWith(id!);
  });

  it("cancels a notification whose scheduling resolves after the timer was skipped", async () => {
    let resolveSchedule: (id: string) => void = () => undefined;
    mockSchedule.mockImplementationOnce(() => new Promise<string>((resolve) => (resolveSchedule = resolve)));

    useRestTimerStore.getState().start(60, "Squat");
    useRestTimerStore.getState().skip();
    resolveSchedule("late-notif");
    await flush();

    expect(mockCancel).toHaveBeenCalledWith("late-notif");
    expect(useRestTimerStore.getState().notificationId).toBeNull();
  });

  it("starting a new rest replaces the previous one", async () => {
    useRestTimerStore.getState().start(60, "Squat");
    await flush();
    const firstId = useRestTimerStore.getState().notificationId;

    jest.setSystemTime(1_010_000);
    useRestTimerStore.getState().start(120, "Développé couché");
    await flush();

    const state = useRestTimerStore.getState();
    expect(mockCancel).toHaveBeenCalledWith(firstId!);
    expect(state.endsAt).toBe(1_010_000 + 120_000);
    expect(state.exerciseName).toBe("Développé couché");
  });

  it("clears itself with a haptic when the time is up in the foreground", async () => {
    useRestTimerStore.getState().start(30, "Squat");
    await flush();

    jest.advanceTimersByTime(29_000);
    expect(useRestTimerStore.getState().endsAt).not.toBeNull();

    jest.advanceTimersByTime(1_000);
    expect(useRestTimerStore.getState().endsAt).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it("does nothing on extend when no rest is running", () => {
    useRestTimerStore.getState().extend(15);
    expect(useRestTimerStore.getState().endsAt).toBeNull();
    expect(mockSchedule).not.toHaveBeenCalled();
  });
});
