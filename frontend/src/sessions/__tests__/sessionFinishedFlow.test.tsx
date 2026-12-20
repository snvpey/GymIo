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

import { CELEBRATION_DURATION_MS } from "@/components/motion/CelebrationOverlay";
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
