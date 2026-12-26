// GYM-210: profile of another account. A private profile not followed shows only photo, name and
// Suivre; once visible: follower counts, Partager, the « ... » menu (Signaler, Bloquer) and the
// Activités, Évolution and Badges tabs. Never a weight, never a 0 for missing data.
// GYM-219: a Posts tab comes first once the content is visible.
import React from "react";
import { fireEvent, render, waitFor, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import type { PublicProfile } from "@/services/socialService";

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
  useRoute: () => ({ key: "k", name: "PublicProfile", params: { username: "Wanda" } }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/components/AchievementIcon", () => ({ AchievementIcon: () => null }));
jest.mock("@/components/BodyMap", () => ({ WorkoutMuscleVisualization: () => null }));
jest.mock("@/performance/progress/ProgressView", () => {
  const { View } = jest.requireActual("react-native");
  return { WeeksChart: () => <View testID="weeks-chart" /> };
});
jest.mock("@/profile/social/FeedCard", () => {
  const { Text } = jest.requireActual("react-native");
  return { FeedCard: ({ item }: { item: { workoutName: string } }) => <Text>{item.workoutName}</Text> };
});
jest.mock("@/utils/alert", () => ({ showAlert: jest.fn() }));
jest.mock("@/profile/posts/PostCards", () => {
  const { Text } = jest.requireActual("react-native");
  const Card = ({ post, onOpen }: { post: { body: string }; onOpen: () => void }) => <Text onPress={onOpen}>{post.body}</Text>;
  return { ArticleCard: Card, NoteCard: Card };
});
jest.mock("@/services/postService", () => ({ POSTS_PAGE_SIZE: 20, postService: { byAuthor: jest.fn() } }));
jest.mock("@/network/useNetworkStatus", () => ({ useNetworkStatus: () => ({ isOffline: false }) }));
jest.mock("@/services/muscleService", () => ({ muscleService: { listAll: jest.fn(async () => []) } }));
jest.mock("@/services/socialService", () => ({
  ...jest.requireActual("@/services/socialService"),
  socialService: {
    getProfile: jest.fn(),
    getActivities: jest.fn(),
    reportProfile: jest.fn(async () => undefined),
    block: jest.fn(async () => undefined),
    follow: jest.fn(async () => undefined),
    unfollow: jest.fn(async () => undefined),
    followers: jest.fn(async () => []),
  },
}));
jest.mock("@/services/messageService", () => ({ messageService: { open: jest.fn() } }));

import { socialService } from "@/services/socialService";
import { postService } from "@/services/postService";
import { messageService } from "@/services/messageService";
import { showAlert } from "@/utils/alert";
import { PublicProfileScreen } from "../PublicProfileScreen";

const getProfile = socialService.getProfile as jest.Mock;
const getActivities = socialService.getActivities as jest.Mock;
const byAuthor = postService.byAuthor as jest.Mock;
const alertMock = showAlert as jest.Mock;

const locked: PublicProfile = {
  username: "Wanda",
  avatarUrl: null,
  publicProfile: false,
  contentVisible: false,
  relation: "NONE",
  completedSessions: null,
  records: null,
  musclesLast30Days: null,
  followers: null,
  following: null,
  evolution: null,
  badges: null,
};

const visible: PublicProfile = {
  ...locked,
  contentVisible: true,
  relation: "FOLLOWING",
  completedSessions: 3,
  records: [],
  followers: 12,
  following: 1,
  evolution: [
    { weekStart: "2026-12-07", sessions: null, durationSeconds: null },
    { weekStart: "2026-12-14", sessions: 2, durationSeconds: 3600 },
    { weekStart: "2026-12-21", sessions: 1, durationSeconds: 1800 },
  ],
  badges: [
    { code: "WORKOUT_COUNT_1", category: "WORKOUT_COUNT", tier: 1, threshold: 1 },
    { code: "BODY_TRACKING_1", category: "BODY_TRACKING", tier: 1, threshold: 1 },
  ],
};

const ONE_NOTE = [{ id: "p1", type: "NOTE", body: "Jambes faites" }];

function renderScreen(profile: PublicProfile, posts: unknown[] = ONE_NOTE) {
  getProfile.mockResolvedValue(profile);
  getActivities.mockResolvedValue({
    content: [{ sessionId: "s1", workoutName: "Push day" }],
    number: 0,
    last: true,
    totalElements: 1,
  });
  byAuthor.mockResolvedValue({ content: posts, number: 0, last: true });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <PublicProfileScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("PublicProfileScreen (GYM-210)", () => {
  it("shows only photo, name and Suivre on a private profile not followed", async () => {
    const screen = renderScreen(locked);
    await screen.findByTestId("public-profile-username");

    expect(screen.getByTestId("public-profile-follow")).toBeTruthy();
    expect(screen.queryByTestId("public-profile-counts")).toBeNull();
    expect(screen.queryByTestId("public-profile-share")).toBeNull();
    expect(screen.queryByText(fr.friendProfile.tab_activities)).toBeNull();
    expect(screen.queryByTestId("public-profile-evolution")).toBeNull();
    expect(getActivities).not.toHaveBeenCalled();
    expect(byAuthor).not.toHaveBeenCalled();
  });

  it("shows counts, share and the three tabs once visible", async () => {
    const screen = renderScreen(visible);
    await screen.findByTestId("public-profile-counts");

    // GYM-234: counters with the number on top of its word, the same as on one's own profile.
    expect(within(screen.getByTestId("public-profile-followers")).getByText("12")).toBeTruthy();
    expect(within(screen.getByTestId("public-profile-followers")).getByText("abonnés")).toBeTruthy();
    expect(screen.getByTestId("public-profile-followers").props.accessibilityLabel).toBe("12 abonnés");
    expect(screen.getByTestId("profile-tab-posts").props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId("public-profile-share")).toBeTruthy();
    expect(screen.getByText(fr.friendProfile.tab_activities)).toBeTruthy();
    expect(screen.getByText(fr.friendProfile.tab_evolution)).toBeTruthy();
    expect(screen.getByText(fr.friendProfile.tab_badges)).toBeTruthy();
    fireEvent.press(screen.getByText(fr.friendProfile.tab_activities));
    expect(await screen.findByText("Push day")).toBeTruthy();
    expect(getActivities).toHaveBeenCalledWith("Wanda", 0, expect.any(Number));
  });

  it("the sessions counter opens Activités, and is left out when its owner hides it (GYM-234)", async () => {
    const screen = renderScreen(visible);
    await screen.findByTestId("public-profile-counts");
    expect(screen.getByTestId("public-profile-sessions").props.accessibilityLabel).toBe("3 séances");
    fireEvent.press(screen.getByTestId("public-profile-sessions"));
    expect(await screen.findByText("Push day")).toBeTruthy();
    screen.unmount();

    const hidden = renderScreen({ ...visible, completedSessions: null });
    await hidden.findByTestId("public-profile-counts");
    expect(hidden.queryByTestId("public-profile-sessions")).toBeNull();
    expect(hidden.getByTestId("public-profile-followers")).toBeTruthy();
  });

  it("shows the kudos received as a 4th counter, left out when hidden or none (GYM-235)", async () => {
    const screen = renderScreen({ ...visible, kudosReceived: 1 });
    await screen.findByTestId("public-profile-counts");
    expect(within(screen.getByTestId("public-profile-kudos")).getByText("bravo reçu")).toBeTruthy();
    expect(screen.getByTestId("public-profile-kudos").props.accessibilityLabel).toBe("1 bravo reçu");
    screen.unmount();

    for (const kudosReceived of [null, 0, undefined]) {
      const hidden = renderScreen({ ...visible, kudosReceived });
      await hidden.findByTestId("public-profile-counts");
      expect(hidden.queryByTestId("public-profile-kudos")).toBeNull();
      hidden.unmount();
    }
  });

  it("opens on the Posts tab, and a post opens in the Profil stack (GYM-219)", async () => {
    const screen = renderScreen(visible);
    expect(await screen.findByText("Jambes faites")).toBeTruthy();
    expect(byAuthor).toHaveBeenCalledWith("Wanda", 0, 20);
    fireEvent.press(screen.getByText("Jambes faites"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "PostDetail", params: { postId: "p1" }, initial: false });
  });

  it("offers Message only when both accounts follow each other, and opens the conversation (GYM-221)", async () => {
    (socialService.followers as jest.Mock).mockResolvedValue([{ username: "wanda", avatarUrl: null }]);
    (messageService.open as jest.Mock).mockResolvedValue({ id: "c1", username: "Wanda" });
    const screen = renderScreen(visible);
    fireEvent.press(await screen.findByTestId("public-profile-message"));
    await waitFor(() => expect(messageService.open).toHaveBeenCalledWith("Wanda"));
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith("Profile", {
        screen: "Conversation",
        params: { conversationId: "c1", username: "Wanda" },
        initial: false,
      }),
    );
  });

  it("has no Message button without a follow back, on a locked profile or on one's own (GYM-221)", async () => {
    (socialService.followers as jest.Mock).mockResolvedValue([]);
    const notMutual = renderScreen(visible);
    await notMutual.findByTestId("public-profile-counts");
    await waitFor(() => expect(socialService.followers).toHaveBeenCalled());
    expect(notMutual.queryByTestId("public-profile-message")).toBeNull();
    notMutual.unmount();

    const lockedScreen = renderScreen(locked);
    await lockedScreen.findByTestId("public-profile-username");
    expect(lockedScreen.queryByTestId("public-profile-message")).toBeNull();
    lockedScreen.unmount();

    const self = renderScreen({ ...visible, relation: "SELF" });
    await self.findByTestId("public-profile-username");
    expect(self.queryByTestId("public-profile-message")).toBeNull();
  });

  it("says when the account has no post yet (GYM-219)", async () => {
    const screen = renderScreen(visible, []);
    expect(await screen.findByText(fr.friendProfile.postsEmpty)).toBeTruthy();
  });

  it("shows the bio when the backend sends it, nothing otherwise (GYM-218)", async () => {
    const withBio = renderScreen({ ...visible, bio: "Jambes le lundi." });
    expect((await withBio.findByTestId("public-profile-bio")).props.children).toBe("Jambes le lundi.");
    withBio.unmount();

    const lockedScreen = renderScreen(locked);
    await lockedScreen.findByTestId("public-profile-username");
    expect(lockedScreen.queryByTestId("public-profile-bio")).toBeNull();
  });

  it("Évolution sums sessions and duration of the weeks with data, without volume", async () => {
    const screen = renderScreen(visible);
    fireEvent.press(await screen.findByText(fr.friendProfile.tab_evolution));

    await screen.findByTestId("public-profile-evolution");
    expect(screen.getByTestId("weeks-chart")).toBeTruthy();
    expect(within(screen.getByTestId("public-profile-evolution-sessions")).getByText("3")).toBeTruthy();
    expect(within(screen.getByTestId("public-profile-evolution-duration")).getByText("1 h 30")).toBeTruthy();
    expect(screen.queryByText(fr.progress.metricVolume)).toBeNull();
  });

  it("Badges never lists a body tracking badge", async () => {
    const screen = renderScreen(visible);
    fireEvent.press(await screen.findByText(fr.friendProfile.tab_badges));

    await screen.findByTestId("public-profile-badge-WORKOUT_COUNT");
    expect(screen.queryByTestId("public-profile-badge-BODY_TRACKING")).toBeNull();
  });

  it("the « ... » menu reports the profile after confirmation", async () => {
    const screen = renderScreen(visible);
    fireEvent.press(await screen.findByTestId("public-profile-menu"));

    const menuButtons = alertMock.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(menuButtons.map((b) => b.text)).toEqual([fr.friendProfile.report, fr.social.block, fr.common.cancel]);
    menuButtons[0].onPress!();
    const confirmButtons = alertMock.mock.calls[1][2] as { text: string; onPress?: () => void }[];
    confirmButtons.find((b) => b.text === fr.friendProfile.report)!.onPress!();

    await waitFor(() => expect(socialService.reportProfile).toHaveBeenCalledWith("Wanda"));
  });

  it("has no menu on one's own profile", async () => {
    const screen = renderScreen({ ...visible, relation: "SELF" });
    await screen.findByTestId("public-profile-username");

    expect(screen.queryByTestId("public-profile-menu")).toBeNull();
    expect(screen.queryByTestId("public-profile-follow")).toBeNull();
  });

  it("shows the « Compte GymIo » badge on a GymIo demo account, even locked, never on others (GYM-233)", async () => {
    const demo = renderScreen({ ...visible, demo: true });
    expect(await demo.findByTestId("public-profile-demo-badge")).toBeTruthy();
    demo.unmount();

    const lockedDemo = renderScreen({ ...locked, demo: true });
    expect(await lockedDemo.findByTestId("public-profile-demo-badge")).toBeTruthy();
    lockedDemo.unmount();

    const real = renderScreen(visible);
    await real.findByTestId("public-profile-username");
    expect(real.queryByTestId("public-profile-demo-badge")).toBeNull();
  });

  it("shows the Fonte total as a counter, left out when locked, unknown or none (GYM-215)", async () => {
    const withFonte = renderScreen({ ...visible, fonte: 85 });
    expect(await withFonte.findByTestId("public-profile-fonte")).toBeTruthy();
    expect(withFonte.getByTestId("public-profile-fonte").props.accessibilityLabel).toBe("85 Fonte au total");
    withFonte.unmount();

    const none = renderScreen({ ...visible, fonte: 0 });
    await none.findByTestId("public-profile-counts");
    expect(none.queryByTestId("public-profile-fonte")).toBeNull();
    none.unmount();

    const lockedScreen = renderScreen(locked);
    await lockedScreen.findByTestId("public-profile-username");
    expect(lockedScreen.queryByTestId("public-profile-fonte")).toBeNull();
  });
});
