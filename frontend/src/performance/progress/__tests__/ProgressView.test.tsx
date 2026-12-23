// GYM-211: Progrès shows the weeks before the account without a bar (never 0 sessions) and offers
// to set a weekly goal when there is none; with a goal, the ring counts the sessions of the week.
import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import type { WeeklyProgress } from "../weeklyProgress";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-svg", () => ({ __esModule: true, default: () => null, Circle: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/sessionService", () => ({ sessionService: { getWeeklyProgress: jest.fn() } }));
jest.mock("@/services/userService", () => ({
  userService: { getSessionGoals: jest.fn(), updateSessionGoals: jest.fn(async (goals: object) => goals) },
}));

import { sessionService } from "@/services/sessionService";
import { userService } from "@/services/userService";
import { ProgressView } from "../ProgressView";

const weeks = (values: (number | null)[]) =>
  values.map((sessions, index) => ({
    weekStart: `2026-${String(9 + Math.floor(index / 4)).padStart(2, "0")}-${String(1 + (index % 4) * 7).padStart(2, "0")}`,
    sessions,
    durationSeconds: sessions === null ? null : sessions * 3600,
    volumeKg: sessions === null ? null : sessions * 1000,
  }));

function renderView(progress: WeeklyProgress, weeklyGoal: number | null) {
  (sessionService.getWeeklyProgress as jest.Mock).mockResolvedValue(progress);
  (userService.getSessionGoals as jest.Mock).mockResolvedValue({ sessionsPerWeek: weeklyGoal, sessionsPerMonth: null, sessionsPerYear: null });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ProgressView />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("ProgressView", () => {
  // GYM-204: without any session, an empty state with the way to start one.
  it("invites to start a session when the 12 weeks have none", async () => {
    const view = renderView({ weeks: weeks([null, null, null, null, null, null, null, null, null, 0, 0, 0]), trainingDays: [] }, null);

    fireEvent.press(await view.findByText(fr.progress.emptyAction));
    expect(mockNavigate).toHaveBeenCalledWith("Workouts");
  });

  // GYM-229: and nothing else full of 0 next to it, only the invitation and the goal.
  it("hides the week, the training log and the trends without any session", async () => {
    const view = renderView({ weeks: weeks([null, null, null, null, null, null, null, null, null, 0, 0, 0]), trainingDays: [] }, null);
    await view.findByTestId("progress-empty");
    await view.findByTestId("progress-goal-empty");
    expect(view.queryByTestId("progress-week")).toBeNull();
    expect(view.queryByTestId("progress-log")).toBeNull();
    expect(view.queryByTestId("progress-trends")).toBeNull();
  });

  it("has no empty state once a session exists", async () => {
    const view = renderView({ weeks: weeks([null, null, null, null, null, null, null, null, null, null, 1, 0]), trainingDays: [] }, null);

    await view.findByText(fr.progress.goalSet);
    expect(view.queryByText(fr.progress.empty)).toBeNull();
  });

  it("leaves the weeks before the account empty and offers to set a goal", async () => {
    const view = renderView({ weeks: weeks([null, null, null, null, null, null, null, null, null, null, 1, 2]), trainingDays: [] }, null);

    expect(await view.findByText(fr.progress.goalSet)).toBeTruthy();
    expect(view.getAllByTestId("progress-bar-empty")).toHaveLength(10);
    expect(view.getAllByTestId("progress-bar")).toHaveLength(2);
    expect(view.getByText(fr.progress.trendsEmpty)).toBeTruthy();
  });

  it("counts the week's sessions against the weekly goal and shows the trends", async () => {
    const view = renderView({ weeks: weeks([1, 1, 1, 1, 1, 1, 1, 3, 3, 3, 3, 2]), trainingDays: [] }, 3);

    expect(await view.findByTestId("progress-goal")).toBeTruthy();
    expect(view.getByTestId("progress-goal-count").props.children).toBe("2/3");
    expect(view.getByText("Encore 1 séance pour l'atteindre")).toBeTruthy();
    expect(view.getAllByText(fr.progress.trendUp).length).toBe(3);
  });

  it("switches the chart metric and opens the goals editor", async () => {
    const view = renderView({ weeks: weeks([null, null, null, null, null, null, null, null, null, null, 1, 2]), trainingDays: [] }, null);

    fireEvent.press(await view.findByTestId("progress-metric-duration"));
    expect(view.getByText("2 h 0 min")).toBeTruthy();
    fireEvent.press(view.getByTestId("progress-goal-set"));
    expect(await view.findByText(fr.progress.goalsSheetTitle)).toBeTruthy();
  });
});
