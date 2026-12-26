// GYM-209: finishing a session first plays the celebration, then GYM-208's optional photo, then
// shows the recap.
import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => false, isReducedMotion: () => false }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/socialService", () => ({
  socialService: { getSettings: jest.fn(() => new Promise(() => {})), setSessionSharing: jest.fn() },
}));

jest.mock("@/services/performanceService", () => ({ performanceService: { getProgression: jest.fn() } }));

import { CELEBRATION_DURATION_MS } from "@/components/motion/CelebrationOverlay";
import { performanceService } from "@/services/performanceService";
import fr from "@/i18n/fr-FR";
import { SessionFinishedFlow } from "../SessionScreen";

describe("SessionFinishedFlow (GYM-209)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("celebrates first, offers the photo, then shows the recap", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const screen = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <SessionFinishedFlow
            sessionId="s1"
            summary={{ workoutName: "Push day", elapsedSeconds: 1800, sets: 12, calories: null }}
            onDone={jest.fn()}
          />
        </ThemeProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("celebration")).toBeTruthy();
    expect(screen.queryByTestId("session-finished")).toBeNull();
    act(() => jest.advanceTimersByTime(CELEBRATION_DURATION_MS + 50));
    expect(screen.queryByTestId("celebration")).toBeNull();
    expect(screen.getByTestId("session-photo-step")).toBeTruthy();
    fireEvent.press(screen.getByTestId("session-photo-skip"));
    expect(screen.getByTestId("session-finished")).toBeTruthy();
    expect(screen.queryByTestId("session-finished-photo")).toBeNull();
  });
});

describe("Session recap (GYM-237)", () => {
  const startedAt = "2026-12-23T18:00:00Z";
  const exercises = [
    { exerciseId: "e1", exerciseCode: "SQUAT_X", exerciseName: "Squat" },
    { exerciseId: "e2", exerciseCode: "CURL_X", exerciseName: "Curl" },
  ];

  function showRecap(summary: Record<string, unknown>) {
    jest.useFakeTimers();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const screen = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <SessionFinishedFlow
            sessionId="s1"
            summary={{ workoutName: "Leg day", elapsedSeconds: 1800, sets: 12, calories: null, ...summary }}
            onDone={jest.fn()}
          />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    act(() => jest.advanceTimersByTime(CELEBRATION_DURATION_MS + 50));
    fireEvent.press(screen.getByTestId("session-photo-skip"));
    jest.useRealTimers();
    return screen;
  }

  beforeEach(() => jest.clearAllMocks());

  it("lists only the exercises whose record fell, and the volume when there is one", async () => {
    (performanceService.getProgression as jest.Mock).mockImplementation(async (id: string) =>
      id === "e1"
        ? [
            { sessionStartedAt: "2026-12-10T18:00:00Z", value: 100 },
            { sessionStartedAt: startedAt, value: 105 },
          ]
        : [
            { sessionStartedAt: "2026-12-10T18:00:00Z", value: 40 },
            { sessionStartedAt: startedAt, value: 38 },
          ],
    );
    const screen = showRecap({ volumeKg: 4200, startedAt, exercises });

    expect(await screen.findByTestId("session-finished-records")).toBeTruthy();
    expect(screen.getByText(fr.session.newRecord.replace("{{name}}", "Squat"))).toBeTruthy();
    expect(screen.queryByText(fr.session.newRecord.replace("{{name}}", "Curl"))).toBeNull();
    expect(screen.getByTestId("session-finished-stat-volume")).toBeTruthy();
    expect(performanceService.getProgression).toHaveBeenCalledWith("e1", "ESTIMATED_ONE_REP_MAX_KG", "ALL");
  });

  it("shows no record line without a record and no volume, never 0, without loaded sets", async () => {
    (performanceService.getProgression as jest.Mock).mockResolvedValue([{ sessionStartedAt: startedAt, value: 80 }]);
    const screen = showRecap({ volumeKg: null, startedAt, exercises });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId("session-finished-records")).toBeNull();
    expect(screen.queryByTestId("session-finished-stat-volume")).toBeNull();
    expect(screen.getByTestId("session-finished-stat-duration")).toBeTruthy();
  });

  it("shows « +10 Fonte » when the session earned some, nothing at 0 (GYM-215)", async () => {
    (performanceService.getProgression as jest.Mock).mockResolvedValue([]);
    const earned = showRecap({ fonteEarned: 10 });
    expect(earned.getByTestId("session-finished-fonte")).toBeTruthy();
    expect(earned.getByText("+10 Fonte")).toBeTruthy();
    expect(earned.getByTestId("session-finished-fonte").props.accessibilityLabel).toBe("Tu gagnes 10 Fonte");
    earned.unmount();

    const capped = showRecap({ fonteEarned: 0 });
    expect(capped.queryByTestId("session-finished-fonte")).toBeNull();
    capped.unmount();

    const unknown = showRecap({});
    expect(unknown.queryByTestId("session-finished-fonte")).toBeNull();
  });
});
