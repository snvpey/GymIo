// GYM-209: the end of session celebration plays about 2 s then hands over to the recap; a tap
// skips it; with Réduire les animations the final state shows at once.
import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

let mockReduced = false;
jest.mock("@/hooks/useReducedMotion", () => ({
  useReducedMotion: () => mockReduced,
  isReducedMotion: () => mockReduced,
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

import { CELEBRATION_DURATION_MS, CELEBRATION_STATIC_MS, CelebrationOverlay } from "../CelebrationOverlay";

function renderOverlay(onDone: () => void) {
  return render(
    <ThemeProvider>
      <CelebrationOverlay onDone={onDone} />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  mockReduced = false;
});
afterEach(() => {
  jest.useRealTimers();
});

describe("CelebrationOverlay (GYM-209)", () => {
  it("plays about 2 s, says « Bien joué ! », then hands over once", () => {
    const onDone = jest.fn();
    const screen = renderOverlay(onDone);

    expect(screen.getByText(fr.session.celebrationTitle)).toBeTruthy();
    expect(screen.getByTestId("celebration-text")).toBeTruthy();
    act(() => jest.advanceTimersByTime(CELEBRATION_DURATION_MS - 100));
    expect(onDone).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(200));
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId("celebration"));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("is skipped by a tap", () => {
    const onDone = jest.fn();
    const screen = renderOverlay(onDone);

    fireEvent.press(screen.getByTestId("celebration"));
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(CELEBRATION_DURATION_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("shows the final state at once with Réduire les animations", () => {
    mockReduced = true;
    const onDone = jest.fn();
    const screen = renderOverlay(onDone);

    const final = screen.getByTestId("celebration-final");
    const style = Array.isArray(final.props.style) ? Object.assign({}, ...final.props.style.flat()) : final.props.style;
    expect(style.opacity).toBe(1);
    expect(screen.queryByTestId("celebration-text")).toBeNull();
    act(() => jest.advanceTimersByTime(CELEBRATION_STATIC_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
