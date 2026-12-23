// GYM-226: the home carousel (week summary, weekly goal, streak). A new account never sees a 0,
// each card invites to act instead, and every button opens the right screen.
import React from "react";
import { fireEvent, render, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import type { WeekProgress } from "@/performance/progress/weeklyProgress";
import { goalProgress, weekSummary } from "../homeCarousel";
import { lightTheme } from "@/theme/tokens";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/performance/progress/ProgressView", () => ({
  WEEKLY_PROGRESS_KEY: ["performance", "weekly-progress"],
  SESSION_GOALS_KEY: ["goals"],
}));
jest.mock("@/services/sessionService", () => ({ sessionService: { getWeeklyProgress: jest.fn() } }));
jest.mock("@/services/userService", () => ({ userService: { getSessionGoals: jest.fn() } }));

import { sessionService } from "@/services/sessionService";
import { userService } from "@/services/userService";
import { HomeSummaryCarousel } from "../HomeSummaryCarousel";

function week(sessions: number | null, durationSeconds: number | null = null, volumeKg: number | null = null): WeekProgress {
  return { weekStart: "2026-12-21", sessions, durationSeconds, volumeKg };
}

function renderCarousel({
  weeks,
  goal,
  currentStreak = 0,
  longestStreak = 0,
}: {
  weeks: WeekProgress[];
  goal: number | null;
  currentStreak?: number;
  longestStreak?: number;
}) {
  (sessionService.getWeeklyProgress as jest.Mock).mockResolvedValue({ weeks, trainingDays: [] });
  (userService.getSessionGoals as jest.Mock).mockResolvedValue({ sessionsPerWeek: goal, sessionsPerMonth: null, sessionsPerYear: null });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <HomeSummaryCarousel currentStreak={currentStreak} longestStreak={longestStreak} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("weekSummary", () => {
  it("is null without a session this week, so the card invites instead of showing 0", () => {
    expect(weekSummary(undefined)).toBeNull();
    expect(weekSummary([])).toBeNull();
    expect(weekSummary([week(2), week(0)])).toBeNull();
    expect(weekSummary([week(2), week(null)])).toBeNull();
  });

  it("compares with last week only when last week has data", () => {
    expect(weekSummary([week(1), week(3, 5400, 2400)])).toEqual({
      sessions: 3,
      durationSeconds: 5400,
      volumeKg: 2400,
      sessionsChange: 2,
    });
    expect(weekSummary([week(null), week(1, 0, 0)])).toEqual({
      sessions: 1,
      durationSeconds: null,
      volumeKg: null,
      sessionsChange: null,
    });
  });

  it("caps the goal progress between 0 and 1", () => {
    expect(goalProgress(1, 4)).toBe(0.25);
    expect(goalProgress(5, 3)).toBe(1);
    expect(goalProgress(1, 0)).toBe(0);
  });
});

describe("HomeSummaryCarousel", () => {
  it("a new account sees three invitations and no 0", async () => {
    const screen = renderCarousel({ weeks: [week(null), week(null)], goal: null });
    expect(await screen.findByTestId("home-summary-invite")).toBeTruthy();
    expect(await screen.findByTestId("home-goal-invite")).toBeTruthy();
    expect(screen.getByTestId("home-streak-invite")).toBeTruthy();
    expect(screen.queryByTestId("home-streak-best")).toBeNull();
    expect(screen.queryByText("0")).toBeNull();

    fireEvent.press(screen.getByTestId("home-summary-start"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Workouts");
    fireEvent.press(screen.getByTestId("home-goal-set"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Performance");
    fireEvent.press(screen.getByTestId("home-streak-log"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Workouts");
  });

  it("shows the week, its change from last week and the goal progress", async () => {
    const screen = renderCarousel({ weeks: [week(1), week(2, 4800, 1250)], goal: 3, currentStreak: 4, longestStreak: 9 });
    const sessions = await screen.findByTestId("home-summary-sessions");
    expect(within(sessions).getByText("2")).toBeTruthy();
    expect(screen.getByTestId("home-summary-change").props.accessibilityLabel).toBe("1 de plus que la semaine passée");
    expect(within(screen.getByTestId("home-summary-duration")).getByText("1 h 20 min")).toBeTruthy();
    expect(within(screen.getByTestId("home-summary-volume")).getByText(/1.?250 kg/)).toBeTruthy();
    expect((await screen.findByTestId("home-goal-progress")).props.children).toBe("2 / 3 séances");
    expect(screen.queryByTestId("home-goal-reached")).toBeNull();
    expect(within(screen.getByTestId("home-card-streak")).getByText("4")).toBeTruthy();
    expect(screen.getByTestId("home-streak-best").props.children).toBe("9 jours");

    fireEvent.press(screen.getByTestId("home-summary-more"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Performance");
    fireEvent.press(screen.getByTestId("home-goal-start"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Workouts");
  });

  it("leaves out an unknown duration and volume, and says when the goal is reached", async () => {
    const screen = renderCarousel({ weeks: [week(null), week(3)], goal: 3 });
    await screen.findByTestId("home-summary-sessions");
    expect(screen.queryByTestId("home-summary-change")).toBeNull();
    expect(screen.queryByTestId("home-summary-duration")).toBeNull();
    expect(screen.queryByTestId("home-summary-volume")).toBeNull();
    expect(await screen.findByText(fr.homeCarousel.goalReached)).toBeTruthy();
    expect(screen.queryByTestId("home-goal-start")).toBeNull();
  });
});

describe("streak card colors (GYM-236)", () => {
  it("shows the streak in positive", async () => {
    const screen = renderCarousel({ weeks: [week(1)], goal: null, currentStreak: 4, longestStreak: 6 });
    const count = await screen.findByTestId("home-streak-count");
    const style = Array.isArray(count.props.style) ? Object.assign({}, ...count.props.style.flat()) : count.props.style;
    expect(style.color).toBe(lightTheme.positive);
  });
});
