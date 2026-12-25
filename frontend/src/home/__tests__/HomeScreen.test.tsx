// GYM-236: the Home blocks never show a 0 for an account without data: no « 0 séance » next to
// the activity title, an invitation instead; the muscle gauge uses the chart color.
import React from "react";
import { render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true, isReducedMotion: () => true }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("../GettingStartedCard", () => ({ GettingStartedCard: () => null }));
jest.mock("../HomeSummaryCarousel", () => ({ HomeSummaryCarousel: () => null }));
jest.mock("../HomeFeedSection", () => ({ HomeFeedSection: () => null }));
jest.mock("../HomeFollowSuggestions", () => ({ HomeFollowSuggestions: () => null }));
jest.mock("../HomeDiscoverSection", () => ({ HomeDiscoverSection: () => null }));
jest.mock("../HomePopularWorkouts", () => ({ HomePopularWorkouts: () => null }));
jest.mock("../HomeHeaderActions", () => ({ HomeHeaderActions: () => null }));
jest.mock("@/components/ProfileHeaderButton", () => ({
  PROFILE_HEADER_BUTTON_CLEARANCE: 0,
  ProfileHeaderButton: () => null,
  useHeaderScrollVisibility: () => ({ onScroll: undefined, hideProgress: false, scrolled: false }),
}));
jest.mock("@/services/userService", () => ({ userService: { getProfile: jest.fn(async () => ({ displayName: "Alex" })) } }));
jest.mock("@/services/sessionService", () => ({
  sessionService: { getStreak: jest.fn(), getLifetimeSessionsCount: jest.fn(), getCalendar: jest.fn() },
}));
jest.mock("@/services/statisticsService", () => ({ statisticsService: { getMuscleStatistics: jest.fn() } }));
jest.mock("@/services/performanceService", () => ({ performanceService: { getTopRecords: jest.fn() } }));

import { sessionService } from "@/services/sessionService";
import { statisticsService } from "@/services/statisticsService";
import { performanceService } from "@/services/performanceService";
import { lightTheme } from "@/theme/tokens";
import { HomeScreen } from "../HomeScreen";

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <HomeScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

function flatStyle(style: unknown): Record<string, unknown> {
  return Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity).filter(Boolean)) : ((style as Record<string, unknown>) ?? {});
}

beforeEach(() => {
  jest.clearAllMocks();
  (sessionService.getStreak as jest.Mock).mockResolvedValue({ currentStreakDays: 0, longestStreakDays: 0 });
  (performanceService.getTopRecords as jest.Mock).mockResolvedValue([]);
});

describe("HomeScreen blocks (GYM-236)", () => {
  it("shows no session count and an invitation when the last weeks are empty", async () => {
    (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(3);
    (sessionService.getCalendar as jest.Mock).mockResolvedValue([]);
    (statisticsService.getMuscleStatistics as jest.Mock).mockResolvedValue([]);
    const screen = renderHome();

    expect(await screen.findByText(fr.home.activityEmpty)).toBeTruthy();
    expect(screen.queryByTestId("home-activity-count")).toBeNull();
    expect(screen.queryByText(/^0 /)).toBeNull();
  });

  it("shows the count once there are sessions in the window", async () => {
    const today = new Date().toISOString().slice(0, 10);
    (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(3);
    (sessionService.getCalendar as jest.Mock).mockResolvedValue([today]);
    (statisticsService.getMuscleStatistics as jest.Mock).mockResolvedValue([]);
    const screen = renderHome();

    expect(await screen.findByTestId("home-activity-count")).toBeTruthy();
  });

  it("fills the muscle gauges with the chart color", async () => {
    (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(3);
    (sessionService.getCalendar as jest.Mock).mockResolvedValue([]);
    (statisticsService.getMuscleStatistics as jest.Mock).mockResolvedValue([
      { muscleCode: "CHEST", muscleName: "Pectoraux", weightedVolumeKg: 1200, sets: 9, sessions: 2 },
    ]);
    const screen = renderHome();

    const fill = await screen.findByTestId("home-muscle-gauge-CHEST");
    expect(flatStyle(fill.props.style).backgroundColor).toBe(lightTheme.chart);
  });
});
