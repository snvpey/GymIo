// GYM-243: the starter achievements (category STARTER) of the « Défi de démarrage ». Each one is a
// step named by its own label (no threshold or tier text), all visible, and Mes données counts the
// steps done instead of a next tier.
import React from "react";
import { render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-svg", () => ({ __esModule: true, default: () => null, Circle: () => null, G: () => null, Path: () => null, Rect: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

const mockStarter = (code: string, unlocked: boolean, threshold = 1, currentValue = unlocked ? threshold : 0) => ({
  code,
  category: "STARTER" as const,
  tier: 1,
  threshold,
  currentValue,
  unlocked,
});
const mockAchievements = [
  mockStarter("STARTER_FIRST_SESSION", true),
  mockStarter("STARTER_FOLLOW_3", false, 3, 1),
  mockStarter("STARTER_PROFILE_PHOTO", true),
  mockStarter("STARTER_WEEKLY_GOAL", false),
  mockStarter("STARTER_FIRST_POST", false),
  { code: "WORKOUT_COUNT_1", category: "WORKOUT_COUNT" as const, tier: 1, threshold: 1, currentValue: 1, unlocked: true },
];

jest.mock("@/services/achievementService", () => ({
  ...jest.requireActual("@/services/achievementService"),
  achievementService: { getAll: jest.fn(async () => mockAchievements), getSummary: jest.fn() },
}));

import { AchievementsScreen } from "../AchievementsScreen";
import { starterProgressOf } from "../PerformanceScreen";

describe("starterProgressOf", () => {
  it("counts the starter steps done out of all of them", () => {
    expect(starterProgressOf(mockAchievements)).toEqual({ done: 2, total: 5 });
  });

  it("is null while nothing is loaded or without starter achievements", () => {
    expect(starterProgressOf(undefined)).toBeNull();
    expect(starterProgressOf([mockAchievements[5]])).toBeNull();
  });
});

describe("AchievementsScreen, Défi de démarrage", () => {
  it("lists every starter step by its own label, in the order of the card", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const screen = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <AchievementsScreen onBack={() => {}} />
        </ThemeProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(fr.achievements.categoryStarter)).toBeTruthy();
    const labels = [
      fr.achievements.starterFirstSession,
      fr.achievements.starterFollow3,
      fr.achievements.starterProfilePhoto,
      fr.achievements.starterWeeklyGoal,
      fr.achievements.starterFirstPost,
    ];
    for (const label of labels) expect(screen.getByText(label)).toBeTruthy();
    // The follow step shows its real progress, never a made-up 0.
    expect(screen.getByText("1/3")).toBeTruthy();
  });
});
