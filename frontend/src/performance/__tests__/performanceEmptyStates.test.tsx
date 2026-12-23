// GYM-229: a new account no longer sees rows of 0 in Performance. Mes données invites to the first
// session and to add measurements, Activité shows one invitation instead of « 0 séance » cards.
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
  useRoute: () => ({ params: {} }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-svg", () => ({ __esModule: true, default: () => null, Circle: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/body3d/Body3DView", () => ({ Body3DView: () => null }));
jest.mock("@/components/LineChart", () => ({ LineChart: () => null }));
jest.mock("@/navigation/navigationRef", () => ({ navigateToWorkouts: jest.fn() }));
jest.mock("@/services/achievementService", () => ({
  ...jest.requireActual("@/services/achievementService"),
  achievementService: {
    getSummary: jest.fn(async () => ({ highestUnlockedPerCategory: [], totalUnlocked: 0, totalCount: 20 })),
    getAll: jest.fn(async () => []),
  },
}));
jest.mock("@/services/userService", () => ({
  userService: {
    getProfile: jest.fn(),
    getBodyMeasurementHistory: jest.fn(async () => ({ content: [] })),
  },
}));
jest.mock("@/services/sessionService", () => ({
  sessionService: {
    getCalendar: jest.fn(async () => []),
    getCalendarSummary: jest.fn(async () => ({ sessionsCount: 0, totalDurationMinutes: 0, activeWeeksCount: 0 })),
    getCalorieStatistics: jest.fn(async () => ({ estimatedCalories: null, days: [] })),
    getSessionsForDay: jest.fn(async () => []),
    getFrequency: jest.fn(),
  },
}));

import { userService } from "@/services/userService";
import { sessionService } from "@/services/sessionService";
import { navigateToWorkouts } from "@/navigation/navigationRef";
import { ActivityTab, MyDataTab } from "../PerformanceScreen";

function wrap(node: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>{node}</ThemeProvider>
    </QueryClientProvider>,
  );
}

const PROFILE = { id: "u1", displayName: "snvpey", latestWeightKg: null, latestHeightCm: null };

beforeEach(() => jest.clearAllMocks());

describe("Mes données without data", () => {
  it("invites to the first session and to add measurements, without « — kg »", async () => {
    (userService.getProfile as jest.Mock).mockResolvedValue(PROFILE);
    const screen = wrap(<MyDataTab onViewAllAchievements={() => undefined} />);

    fireEvent.press(await screen.findByTestId("my-data-achievements-empty-action"));
    expect(mockNavigate).toHaveBeenCalledWith("Workouts");
    fireEvent.press(await screen.findByTestId("my-data-measurements-empty-action"));
    expect(mockNavigate).toHaveBeenCalledWith("Settings", { screen: "ProfileHome", params: { initialTab: "measurements" } });
    expect(screen.queryByText(/—/)).toBeNull();
    expect(screen.queryByTestId("my-data-update")).toBeNull();
  });

  it("shows the weight with a visible Update button once measured", async () => {
    (userService.getProfile as jest.Mock).mockResolvedValue({ ...PROFILE, latestWeightKg: 72.5, latestHeightCm: 180 });
    const screen = wrap(<MyDataTab onViewAllAchievements={() => undefined} />);
    expect(await screen.findByTestId("my-data-update")).toBeTruthy();
    expect(screen.queryByTestId("my-data-measurements-empty")).toBeNull();
    expect(screen.getByText(fr.performance.myDataUpdate)).toBeTruthy();
  });
});

describe("Activité without any session", () => {
  it("shows one invitation instead of the frequency and the month at 0", async () => {
    (sessionService.getFrequency as jest.Mock).mockResolvedValue({ thisWeekCount: 0, thisMonthCount: 0, thisYearCount: 0, averagePerWeek: 0 });
    const screen = wrap(<ActivityTab onViewAllAchievements={() => undefined} />);
    fireEvent.press(await screen.findByTestId("activity-empty-action"));
    expect(navigateToWorkouts).toHaveBeenCalled();
    expect(screen.queryByText(fr.performance.calendarThisMonth)).toBeNull();
  });

  it("keeps the frequency and the month once there are sessions", async () => {
    (sessionService.getFrequency as jest.Mock).mockResolvedValue({ thisWeekCount: 1, thisMonthCount: 3, thisYearCount: 12, averagePerWeek: 1.5 });
    const screen = wrap(<ActivityTab onViewAllAchievements={() => undefined} />);
    expect(await screen.findByText(fr.performance.calendarThisMonth)).toBeTruthy();
    expect(screen.queryByTestId("activity-empty")).toBeNull();
  });
});
