// GYM-227: "Tout prêts" as one horizontal row of big cards per theme; the chevron opens the
// theme's list, a card opens it with its workout unfolded, and the info line never shows a
// missing value.
import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/components/FadeSlideIn", () => ({ FadeSlideIn: ({ children }: { children: React.ReactNode }) => children }));
jest.mock("expo-haptics", () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: { Success: "success" } }));
jest.mock("@/services/exerciseService", () => ({ exerciseService: { getByCodes: jest.fn(async () => []) } }));
jest.mock("@/services/workoutService", () => ({ workoutService: { create: jest.fn() } }));

import { WorkoutExamplesList, exampleInfoLine } from "../WorkoutExamplesList";
import { WORKOUT_EXAMPLES, examplesByTheme } from "../workoutExamples";

function renderList() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const screen = render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <WorkoutExamplesList firstTime={false} contentPaddingBottom={0} onAdded={jest.fn()} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return { ...screen, client };
}

const t = (key: string, options?: Record<string, unknown>) =>
  key === "workouts.exampleLevelBeginner" ? "Débutant" : key === "workouts.metaMinutes" ? `${options?.count} min` : key;

describe("WorkoutExamplesList", () => {
  it("shows one row per theme with its header and cards", () => {
    const { getByTestId, getByText, client, unmount } = renderList();
    for (const group of examplesByTheme()) {
      expect(getByTestId(`examples-row-${group.theme}`)).toBeTruthy();
      expect(getByText(fr.workouts.exampleThemes[group.theme])).toBeTruthy();
      for (const example of group.examples) expect(getByTestId(`example-card-${example.key}`)).toBeTruthy();
    }
    unmount();
    client.clear();
  });

  it("opens the theme list from the header, and comes back", () => {
    const { getByText, getByTestId, queryByTestId, client, unmount } = renderList();
    fireEvent.press(getByText(fr.workouts.exampleThemes.core));
    expect(getByTestId("examples-theme-core")).toBeTruthy();
    expect(queryByTestId("examples-row-start")).toBeNull();
    // Nothing unfolded when the whole group is opened.
    expect(queryByTestId("example-exercises-abs")).toBeNull();
    fireEvent.press(getByTestId("examples-theme-back"));
    expect(getByTestId("examples-row-start")).toBeTruthy();
    unmount();
    client.clear();
  });

  it("opens a card's theme with that workout unfolded", () => {
    const { getByTestId, client, unmount } = renderList();
    fireEvent.press(getByTestId("example-card-legs"));
    expect(getByTestId("examples-theme-gym")).toBeTruthy();
    expect(getByTestId("example-exercises-legs")).toBeTruthy();
    unmount();
    client.clear();
  });

  it("writes the level and the duration only when they are known", () => {
    const base = WORKOUT_EXAMPLES[0];
    expect(exampleInfoLine({ ...base, beginnerFriendly: true, estimatedDurationMinutes: 40 }, t)).toBe("Débutant · 40 min");
    expect(exampleInfoLine({ ...base, beginnerFriendly: false, estimatedDurationMinutes: 50 }, t)).toBe("50 min");
    expect(exampleInfoLine({ ...base, beginnerFriendly: false, estimatedDurationMinutes: 0 }, t)).toBeNull();
  });

  it("gives a card without photo its theme color behind the icon (GYM-236)", () => {
    const { getByTestId, client, unmount } = renderList();
    const example = examplesByTheme()[0].examples[0];
    const placeholder = getByTestId(`example-card-placeholder-${example.key}`);
    const style = Array.isArray(placeholder.props.style) ? Object.assign({}, ...placeholder.props.style) : placeholder.props.style;
    expect(style.backgroundColor).toMatch(/^#[0-9A-F]{8}$/);
    unmount();
    client.clear();
  });

  it("opens a workout asked from Home unfolded in its theme (GYM-242)", () => {
    const example = examplesByTheme()[1].examples[0];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const screen = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <WorkoutExamplesList firstTime={false} contentPaddingBottom={0} onAdded={jest.fn()} openExample={{ key: example.key }} />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId(`examples-theme-${example.theme}`)).toBeTruthy();
    expect(screen.getByTestId(`example-exercises-${example.key}`)).toBeTruthy();
    screen.unmount();
    client.clear();
  });
});
