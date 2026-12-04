// GYM-123: a loading screen never stays a skeleton forever.
import React from "react";
import { Text } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { LoadingFallback, SLOW_LOADING_MS } from "../LoadingFallback";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

function renderFallback(props: Partial<React.ComponentProps<typeof LoadingFallback>> = {}) {
  const onRetry = jest.fn();
  const utils = render(
    <ThemeProvider>
      <LoadingFallback skeleton={<Text>squelette</Text>} onRetry={onRetry} {...props} />
    </ThemeProvider>,
  );
  return { onRetry, ...utils };
}

describe("LoadingFallback", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("shows the skeleton first, without a retry button", () => {
    const { getByText, queryByText } = renderFallback();
    expect(getByText("squelette")).toBeTruthy();
    expect(queryByText("Réessayer")).toBeNull();
  });

  it("adds a notice and a retry button when loading drags on", () => {
    const { getByText, onRetry } = renderFallback();
    act(() => jest.advanceTimersByTime(SLOW_LOADING_MS));
    expect(getByText("Le chargement prend plus de temps que prévu.")).toBeTruthy();
    expect(getByText("squelette")).toBeTruthy();

    fireEvent.press(getByText("Réessayer"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("replaces the skeleton with an error and a retry button when loading failed", () => {
    const { getByText, queryByText, onRetry } = renderFallback({ isError: true });
    expect(queryByText("squelette")).toBeNull();
    expect(getByText("Impossible de charger les données.")).toBeTruthy();

    fireEvent.press(getByText("Réessayer"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
