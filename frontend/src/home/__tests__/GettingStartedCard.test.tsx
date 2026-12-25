// GYM-204: five steps computed from existing data, each opening the screen that sets it; hidden
// until every source answered (never a false 0/5). GYM-240: « Garde le rythme ! » redesign
// (segments, follow counter, weight skipped in the row, cross to close). GYM-243: « Défi de
// démarrage » (post step from the starter achievements, « Succès débloqué », Commencer le défi).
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
jest.mock("expo-haptics", () => ({}));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true, isReducedMotion: () => true }));
jest.mock("@/performance/progress/ProgressView", () => ({ SESSION_GOALS_KEY: ["goals"] }));
jest.mock("@/services/sessionService", () => ({ sessionService: { getLifetimeSessionsCount: jest.fn() } }));
jest.mock("@/services/socialService", () => ({ socialService: { getFollowStats: jest.fn() } }));
jest.mock("@/services/userService", () => ({ userService: { getProfile: jest.fn(), getSessionGoals: jest.fn() } }));
jest.mock("@/services/achievementService", () => ({ achievementService: { getAll: jest.fn() } }));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { sessionService } from "@/services/sessionService";
import { socialService } from "@/services/socialService";
import { userService } from "@/services/userService";
import { achievementService } from "@/services/achievementService";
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
      startChecklist({ sessionsCount: 2, following: undefined, avatarUrl: null, weeklyGoal: null, latestWeightKg: null, postsCount: 0 }).loaded,
    ).toBe(false);
    expect(
      startChecklist({ sessionsCount: 2, following: 0, avatarUrl: null, weeklyGoal: null, latestWeightKg: null, postsCount: undefined }).loaded,
    ).toBe(false);
  });

  it("counts each step from the data", () => {
    const result = startChecklist({ sessionsCount: 1, following: 3, avatarUrl: "x", weeklyGoal: null, latestWeightKg: null, postsCount: 1 });
    expect(result.done).toEqual({ session: true, follow: true, photo: true, goal: false, post: true, weight: false });
    expect(result.doneCount).toBe(4);
    expect(startChecklist({ sessionsCount: 0, following: 2, avatarUrl: null, weeklyGoal: 3, latestWeightKg: 70, postsCount: 0 }).doneCount).toBe(2);
  });

  it("counts a skipped step as done (GYM-240)", () => {
    const result = startChecklist({ sessionsCount: 1, following: 3, avatarUrl: "x", weeklyGoal: 2, latestWeightKg: null, postsCount: 2, skipped: ["weight"] });
    expect(result.done.weight).toBe(true);
    expect(result.allDone).toBe(true);
  });
});

function mockNewAccount(following = 1) {
  (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(1);
  (socialService.getFollowStats as jest.Mock).mockResolvedValue({ following, followers: 0 });
  (userService.getProfile as jest.Mock).mockResolvedValue({ avatarUrl: null, latestWeightKg: null });
  (userService.getSessionGoals as jest.Mock).mockResolvedValue({ sessionsPerWeek: null });
  (achievementService.getAll as jest.Mock).mockResolvedValue([
    { code: "STARTER_FIRST_SESSION", category: "STARTER", tier: 1, threshold: 1, currentValue: 1, unlocked: true },
    { code: "STARTER_FIRST_POST", category: "STARTER", tier: 1, threshold: 1, currentValue: 0, unlocked: false },
  ]);
}

describe("GettingStartedCard (GYM-204, GYM-240, GYM-243)", () => {
  it("shows the steps with the segments and opens the right screens", async () => {
    mockNewAccount();
    const screen = renderCard();

    expect(await screen.findByText(fr.home.startTitle)).toBeTruthy();
    expect(fr.home.startTitle).toBe("Défi de démarrage");
    expect(screen.getByText(fr.home.startSubtitle)).toBeTruthy();
    expect(screen.getByTestId("getting-started-progress").props.children).toBe("1/6");
    expect(screen.getByText("Suis 3 personnes (1/3)")).toBeTruthy();
    expect(screen.getByText(fr.home.startHintFollow)).toBeTruthy();
    expect(screen.getByTestId("getting-started-session").props.accessibilityState).toMatchObject({ checked: true });

    fireEvent.press(screen.getByTestId("getting-started-follow"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "UserSearch", params: {}, initial: false });
    fireEvent.press(screen.getByTestId("getting-started-goal"));
    expect(mockNavigate).toHaveBeenCalledWith("Performance");
    fireEvent.press(screen.getByTestId("getting-started-photo"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "MyProfile" });
    fireEvent.press(screen.getByTestId("getting-started-weight-add"));
    expect(mockNavigate).toHaveBeenCalledWith("Settings", { screen: "ProfileHome", params: { initialTab: "measurements" } });
  });

  it("fills the done segments in positive and leaves the others empty (GYM-236)", async () => {
    mockNewAccount();
    const screen = renderCard();
    await screen.findByTestId("getting-started-card");
    const fill = (step: string) => {
      const style = screen.getByTestId(`getting-started-segment-fill-${step}`).props.style;
      return Array.isArray(style) ? Object.assign({}, ...style.flat()) : style;
    };
    expect(fill("session").width).toBe("100%");
    expect(fill("follow").width).toBe("0%");
    expect(fill("session").backgroundColor).toBe(fill("follow").backgroundColor);
  });

  it("skips the weight from its row and remembers it", async () => {
    mockNewAccount();
    const screen = renderCard();
    await screen.findByTestId("getting-started-card");

    fireEvent.press(screen.getByTestId("getting-started-weight-skip"));
    expect(screen.getByTestId("getting-started-progress").props.children).toBe("2/6");
    expect(screen.queryByTestId("getting-started-weight-skip")).toBeNull();
    expect(screen.getByTestId("getting-started-weight").props.accessibilityState).toMatchObject({ checked: true });
    expect(AsyncStorage.setItem).toHaveBeenCalledWith("gymio.gettingStarted.skipped.v1", JSON.stringify(["weight"]));
  });

  it("goes away for good when closed with the cross", async () => {
    mockNewAccount();
    const screen = renderCard();
    await screen.findByTestId("getting-started-card");

    fireEvent.press(screen.getByTestId("getting-started-hide"));
    expect(screen.queryByTestId("getting-started-card")).toBeNull();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith("gymio.gettingStarted.closed.v1", "1");
  });

  it("stays hidden once it was closed before", async () => {
    mockNewAccount();
    (AsyncStorage.getItem as jest.Mock).mockImplementation(async (key: string) => (key === "gymio.gettingStarted.closed.v1" ? "1" : null));
    const screen = renderCard();

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId("getting-started-card")).toBeNull();
    (AsyncStorage.getItem as jest.Mock).mockImplementation(async () => null);
  });

  it("is not shown when everything is done", async () => {
    (sessionService.getLifetimeSessionsCount as jest.Mock).mockResolvedValue(4);
    (socialService.getFollowStats as jest.Mock).mockResolvedValue({ following: 5, followers: 0 });
    (userService.getProfile as jest.Mock).mockResolvedValue({ avatarUrl: "a.jpg", latestWeightKg: 70 });
    (userService.getSessionGoals as jest.Mock).mockResolvedValue({ sessionsPerWeek: 3 });
    (achievementService.getAll as jest.Mock).mockResolvedValue([
      { code: "STARTER_FIRST_POST", category: "STARTER", tier: 1, threshold: 1, currentValue: 1, unlocked: true },
    ]);
    const screen = renderCard();

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId("getting-started-card")).toBeNull();
  });

  it("opens the composer from the post step and Workouts from « Commencer le défi » (GYM-243)", async () => {
    mockNewAccount();
    const screen = renderCard();
    await screen.findByTestId("getting-started-card");

    expect(screen.getByText(fr.home.startStepPost)).toBeTruthy();
    expect(screen.getByTestId("getting-started-post").props.accessibilityState).toMatchObject({ checked: false });
    fireEvent.press(screen.getByTestId("getting-started-post"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "PostComposer", initial: false });

    fireEvent.press(screen.getByTestId("getting-started-start"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Workouts");
  });

  it("shows « Succès débloqué » on a done step that unlocks an achievement, never on the weight (GYM-243)", async () => {
    mockNewAccount();
    (userService.getProfile as jest.Mock).mockResolvedValue({ avatarUrl: null, latestWeightKg: 72 });
    const screen = renderCard();
    await screen.findByTestId("getting-started-card");

    // Done: the session (unlocks an achievement) and the weight (private, unlocks none).
    expect(screen.getAllByText(fr.home.startUnlocked)).toHaveLength(1);
    expect(screen.getByText(fr.home.startHintWeight)).toBeTruthy();
    expect(screen.queryByText(fr.home.startHintSession)).toBeNull();
  });

  it("counts the post step done once a post is published (GYM-243)", async () => {
    mockNewAccount();
    (achievementService.getAll as jest.Mock).mockResolvedValue([
      { code: "STARTER_FIRST_POST", category: "STARTER", tier: 1, threshold: 1, currentValue: 2, unlocked: true },
    ]);
    const screen = renderCard();
    await screen.findByTestId("getting-started-card");

    expect(screen.getByTestId("getting-started-post").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("getting-started-progress").props.children).toBe("2/6");
  });

  it("stays hidden while the achievements are not answered (never a false step)", async () => {
    mockNewAccount();
    (achievementService.getAll as jest.Mock).mockReturnValue(new Promise(() => {}));
    const screen = renderCard();

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId("getting-started-card")).toBeNull();
  });
});
