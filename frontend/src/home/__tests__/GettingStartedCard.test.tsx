// GYM-204: « Pour bien démarrer », five steps computed from existing data, each opening the
// screen that sets it; hidden until every source answered (never a false 0/5).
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
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) },
}));
jest.mock("@/performance/progress/ProgressView", () => ({ SESSION_GOALS_KEY: ["goals"] }));
jest.mock("@/services/sessionService", () => ({ sessionService: { getLifetimeSessionsCount: jest.fn() } }));
jest.mock("@/services/socialService", () => ({ socialService: { getFollowStats: jest.fn() } }));
jest.mock("@/services/userService", () => ({ userService: { getProfile: jest.fn(), getSessionGoals: jest.fn() } }));

import { sessionService } from "@/services/sessionService";
import { socialService } from "@/services/socialService";
import { userService } from "@/services/userService";
import { startChecklist } from "../startChecklist";
import { GettingStartedCard } from "../GettingStartedCard";

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <GettingStartedCard />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("startChecklist", () => {
  it("is not loaded while a source is missing", () => {
    expect(
      startChecklist({ sessionsCount: 2, following: undefined, avatarUrl: null, weeklyGoal: null, latestWeightKg: null }).loaded,
    ).toBe(false);
  });

  it("counts each step from the data", () => {
    const result = startChecklist({ sessionsCount: 1, following: 3, avatarUrl: "x", weeklyGoal: null, latestWeightKg: null });
    expect(result.done).toEqual({ session: true, follow: true, photo: true, goal: false, weight: false });
    expect(result.doneCount).toBe(3);
    expect(startChecklist({ sessionsCount: 0, following: 2, avatarUrl: null, weeklyGoal: 3, latestWeightKg: 70 }).doneCount).toBe(2);
  });
});

describe("GettingStartedCard (GYM-204)", () => {
  it("shows the five steps with the progress and opens the right screens", async () => {
    (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(1);
    (socialService.getFollowStats as jest.Mock).mockResolvedValue({ following: 1, followers: 0 });
    (userService.getProfile as jest.Mock).mockResolvedValue({ avatarUrl: null, latestWeightKg: null });
    (userService.getSessionGoals as jest.Mock).mockResolvedValue({ sessionsPerWeek: null });
    const screen = renderCard();

    expect(await screen.findByText(fr.home.startTitle)).toBeTruthy();
    expect(screen.getByTestId("getting-started-progress").props.children).toBe("1/5");
    expect(screen.getByText(fr.home.startStepFollow)).toBeTruthy();
    expect(screen.getByTestId("getting-started-session").props.accessibilityState).toMatchObject({ checked: true });

    fireEvent.press(screen.getByTestId("getting-started-follow"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "UserSearch", params: {}, initial: false });
    fireEvent.press(screen.getByTestId("getting-started-goal"));
    expect(mockNavigate).toHaveBeenCalledWith("Performance");
  });

  it("is not shown when everything is done", async () => {
    (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(4);
    (socialService.getFollowStats as jest.Mock).mockResolvedValue({ following: 5, followers: 0 });
    (userService.getProfile as jest.Mock).mockResolvedValue({ avatarUrl: "a.jpg", latestWeightKg: 70 });
    (userService.getSessionGoals as jest.Mock).mockResolvedValue({ sessionsPerWeek: 3 });
    const screen = renderCard();

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId("getting-started-card")).toBeNull();
  });
});
