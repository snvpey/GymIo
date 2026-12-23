// GYM-242: « Workouts tout prêts populaires » on Home. A card opens its workout in Workouts >
// Tout prêts, the header opens Tout prêts, and the row is hidden without any ready-made workout.
import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-haptics", () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: { Success: "success" } }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true, isReducedMotion: () => true }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/exerciseService", () => ({ exerciseService: { getByCodes: jest.fn(async () => []) } }));
jest.mock("@/services/workoutService", () => ({ workoutService: { create: jest.fn() } }));

import { HomePopularWorkouts, POPULAR_WORKOUTS_LIMIT, popularExamples } from "../HomePopularWorkouts";
import { examplesInDisplayOrder } from "@/workouts/workoutExamples";

function renderRow(examples?: Parameters<typeof HomePopularWorkouts>[0]["examples"]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <HomePopularWorkouts examples={examples} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("HomePopularWorkouts (GYM-242)", () => {
  it("keeps the first ready-made workouts, beginner-friendly first", () => {
    const popular = popularExamples();
    expect(popular.length).toBeLessThanOrEqual(POPULAR_WORKOUTS_LIMIT);
    expect(popular[0].key).toBe(examplesInDisplayOrder()[0].key);
  });

  it("opens a workout unfolded in Tout prêts, and Tout prêts from the header", () => {
    const screen = renderRow();
    const first = popularExamples()[0];
    expect(screen.getByText(fr.home.popularWorkoutsTitle)).toBeTruthy();

    fireEvent.press(screen.getByTestId(`example-card-${first.key}`));
    expect(mockNavigate).toHaveBeenCalledWith("Workouts", { intent: "examples", exampleKey: first.key });

    fireEvent.press(screen.getByLabelText(new RegExp(fr.home.popularWorkoutsTitle)));
    expect(mockNavigate).toHaveBeenCalledWith("Workouts", { intent: "examples" });
  });

  it("is hidden without any ready-made workout", () => {
    const screen = renderRow([]);
    expect(screen.queryByTestId("home-popular-workouts")).toBeNull();
  });
});
