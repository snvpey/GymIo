// GYM-241: the celebration of the first session shows once per account, only while the account
// has exactly one finished session, and its buttons open Mes données and the account search.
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
jest.mock("expo-haptics", () => ({}));
jest.mock("@/components/AchievementIcon", () => ({ AchievementIcon: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) },
}));
jest.mock("@/services/sessionService", () => ({ sessionService: { getLifetimeSessionsCount: jest.fn() } }));
jest.mock("@/services/userService", () => ({ userService: { getProfile: jest.fn(async () => ({ id: "u1" })) } }));
jest.mock("@/services/achievementService", () => ({ achievementService: { getAll: jest.fn(async () => []) } }));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { sessionService } from "@/services/sessionService";
import { FirstSessionCelebration, firstSessionAchievement, firstSessionCelebrationKey } from "../FirstSessionCelebration";

function renderBanner() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <FirstSessionCelebration />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const wait = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  jest.clearAllMocks();
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async () => null);
});

describe("FirstSessionCelebration (GYM-241)", () => {
  it("shows after the first session, stores that it was seen, and opens the right screens", async () => {
    (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(1);
    const screen = renderBanner();

    expect(await screen.findByText(fr.home.firstSessionTitle)).toBeTruthy();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(firstSessionCelebrationKey("u1"), "1");

    fireEvent.press(screen.getByTestId("first-session-see"));
    expect(mockNavigate).toHaveBeenCalledWith("Performance", { tab: "myData" });
    fireEvent.press(screen.getByTestId("first-session-friends"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "UserSearch", params: {}, initial: false });
  });

  it("is not shown once seen", async () => {
    (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(1);
    (AsyncStorage.getItem as jest.Mock).mockImplementation(async () => "1");
    const screen = renderBanner();
    await wait();
    expect(screen.queryByTestId("first-session-celebration")).toBeNull();
  });

  it("is not shown after the second session", async () => {
    (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(2);
    const screen = renderBanner();
    await wait();
    expect(screen.queryByTestId("first-session-celebration")).toBeNull();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it("picks the lowest unlocked tier of the session count", () => {
    const badge = (tier: number, unlocked: boolean, category = "WORKOUT_COUNT") =>
      ({ code: `c${tier}`, category, tier, threshold: tier, currentValue: 1, unlocked }) as never;
    expect(firstSessionAchievement([badge(2, true), badge(1, true), badge(3, false)])?.tier).toBe(1);
    expect(firstSessionAchievement([badge(1, true, "STREAK_WEEKS")])).toBeNull();
    expect(firstSessionAchievement(undefined)).toBeNull();
  });
});
