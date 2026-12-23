// GYM-239: the splash leaves after a short hold when the saved session is already restored, and
// keeps the full hold while the restore is still running.
import React from "react";
import { act, render } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("../BrandLoader", () => ({ BrandLoaderContent: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

import { useAuthStore } from "@/auth/useAuthStore";
import { SPLASH_FADE_OUT_MS, SPLASH_HOLD_MS, SPLASH_SHORT_HOLD_MS, SplashScreen } from "../SplashScreen";

const FADE_IN_MS = 300;

function renderSplash(onFinished: () => void) {
  return render(
    <ThemeProvider>
      <SplashScreen onFinished={onFinished} />
    </ThemeProvider>,
  );
}

describe("SplashScreen hold (GYM-239)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("leaves after the short hold when the session is already restored", () => {
    useAuthStore.setState({ status: "unauthenticated" });
    const onFinished = jest.fn();
    renderSplash(onFinished);
    act(() => jest.advanceTimersByTime(FADE_IN_MS + SPLASH_SHORT_HOLD_MS + 10));
    act(() => jest.advanceTimersByTime(SPLASH_FADE_OUT_MS + 100));
    expect(onFinished).toHaveBeenCalled();
  });

  it("keeps the full hold while the session is being restored", () => {
    useAuthStore.setState({ status: "restoring" });
    const onFinished = jest.fn();
    renderSplash(onFinished);
    act(() => jest.advanceTimersByTime(FADE_IN_MS + SPLASH_SHORT_HOLD_MS + 10));
    act(() => jest.advanceTimersByTime(SPLASH_FADE_OUT_MS + 100));
    expect(onFinished).not.toHaveBeenCalled();
    act(() => useAuthStore.setState({ status: "unauthenticated" }));
    act(() => jest.advanceTimersByTime(SPLASH_HOLD_MS));
    act(() => jest.advanceTimersByTime(SPLASH_FADE_OUT_MS + 100));
    expect(onFinished).toHaveBeenCalled();
  });
});
