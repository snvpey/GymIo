// GYM-214: the Profil tab shows the followers and follows with their change over 7 days: a green
// up arrow when accounts were gained, a red down arrow when some were lost, nothing when unchanged.
// GYM-234: dashboard layout (top bar, counters, Modifier and Partager, icon tabs). A counter
// without data is left out, a new account sees invitations instead of 0, empty tabs are hidden.
import React from "react";
import { StyleSheet } from "react-native";
import { lightTheme } from "@/theme/tokens";
import { fireEvent, render, waitFor, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import type { FollowStats } from "@/services/socialService";
import type { WeekProgress } from "@/performance/progress/weeklyProgress";
import { followChange } from "../followStats";
import { myProfileTabs, profileDisplayName } from "@/profile/dashboard/myProfileTabs";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/avatar/AvatarPickerSheet", () => ({ AvatarPickerSheet: () => null }));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/profile/posts/MyPostsSection", () => {
  const { Text } = jest.requireActual("react-native");
  return { MyPostsSection: () => <Text testID="my-posts-section">posts</Text> };
});
jest.mock("@/profile/posts/MyRepostsSection", () => {
  const { Text } = jest.requireActual("react-native");
  return { MyRepostsSection: () => <Text testID="my-reposts-section">repartages</Text> };
});
jest.mock("@/services/postService", () => ({
  ...jest.requireActual("@/services/postService"),
  postService: { repostedBy: jest.fn() },
}));
jest.mock("@/performance/progress/ProgressView", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    WEEKLY_PROGRESS_KEY: ["performance", "weekly-progress"],
    ThisWeekCard: () => <Text testID="this-week-card">semaine</Text>,
  };
});
jest.mock("@/profile/social/PublicProfileCard", () => ({ PUBLIC_PROFILE_SETTINGS_KEY: ["public-profile-settings"] }));
jest.mock("@/services/userService", () => ({
  userService: {
    getProfile: jest.fn(async () => ({
      id: "u1",
      email: "alexis@gymio.test",
      displayName: "snvpey",
      firstName: "Alexis",
      lastName: "Hummel",
      avatarUrl: null,
    })),
  },
}));
jest.mock("@/services/socialService", () => ({
  socialService: {
    getFollowStats: jest.fn(),
    getSettings: jest.fn(async () => ({ publicProfile: false })),
    getActivities: jest.fn(),
  },
}));
jest.mock("@/services/fonteService", () => ({
  FONTE_KEY: ["fonte", "me"],
  fonteService: { getMine: jest.fn(async () => ({ total: 0, earnedToday: 0, dailyCap: 50 })) },
}));
jest.mock("@/services/sessionService", () => ({
  sessionService: { getLifetimeSessionsCount: jest.fn(), getWeeklyProgress: jest.fn() },
}));

import { socialService } from "@/services/socialService";
import { sessionService } from "@/services/sessionService";
import { userService } from "@/services/userService";
import { postService } from "@/services/postService";
import { fonteService } from "@/services/fonteService";
import { MyProfileScreen } from "../MyProfileScreen";

const getFollowStats = socialService.getFollowStats as jest.Mock;
const getActivities = socialService.getActivities as jest.Mock;
const getLifetimeSessionsCount = sessionService.getLifetimeSessionsCount as jest.Mock;
const getWeeklyProgress = sessionService.getWeeklyProgress as jest.Mock;
const repostedBy = postService.repostedBy as jest.Mock;

const NO_CHANGE: FollowStats = { followers: 0, following: 0, followersChange: 0, followingChange: 0, changeWindowDays: 7 };

function week(sessions: number | null): WeekProgress {
  return { weekStart: "2026-12-21", sessions, durationSeconds: null, volumeKg: null };
}

const SHARED = [
  { sessionId: "s1", workoutName: "Push day", durationSeconds: 3600, photoUrl: null },
  { sessionId: "s2", workoutName: "Jambes", durationSeconds: null, photoUrl: "https://cdn.test/s2.jpg" },
];

async function renderScreen(
  stats: FollowStats,
  {
    sessions = 12,
    weeks = [week(2)],
    shared = SHARED,
    reposts = 0,
  }: { sessions?: number; weeks?: WeekProgress[]; shared?: unknown[]; reposts?: number } = {},
) {
  repostedBy.mockResolvedValue({ content: [], number: 0, last: true, totalElements: reposts });
  getFollowStats.mockResolvedValue(stats);
  getLifetimeSessionsCount.mockResolvedValue(sessions);
  getWeeklyProgress.mockResolvedValue({ weeks, trainingDays: [] });
  getActivities.mockResolvedValue({ content: shared, number: 0, last: true });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const screen = render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <MyProfileScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await screen.findByTestId("my-profile-username");
  await waitFor(() => expect(screen.getByTestId("my-profile-followers").props.accessibilityLabel).not.toBe(fr.social.tabFollowers));
  await screen.findByText(`· ${fr.myProfile.privateProfile}`);
  await waitFor(() => expect(getActivities).toHaveBeenCalled());
  return screen;
}

describe("followChange", () => {
  it("is nothing when the count did not change or is unknown", () => {
    expect(followChange(0)).toBeNull();
    expect(followChange(undefined)).toBeNull();
    expect(followChange(null)).toBeNull();
  });

  it("goes up or down by the amount", () => {
    expect(followChange(2)).toEqual({ direction: "up", amount: 2 });
    expect(followChange(-3)).toEqual({ direction: "down", amount: 3 });
  });
});

describe("myProfileTabs (GYM-234)", () => {
  it("keeps Progrès and Séances while loading, and Posts always", () => {
    expect(myProfileTabs({ weeks: undefined, sharedSessions: undefined })).toEqual(["progress", "sessions", "posts"]);
  });

  it("hides Progrès without a session in 12 weeks, and Séances without a shared session", () => {
    expect(myProfileTabs({ weeks: [week(null), week(0)], sharedSessions: 0 })).toEqual(["posts"]);
    expect(myProfileTabs({ weeks: [week(null), week(1)], sharedSessions: 3 })).toEqual(["progress", "sessions", "posts"]);
  });

  it("shows Repartages only once known that something was reposted (GYM-235)", () => {
    expect(myProfileTabs({ weeks: undefined, sharedSessions: undefined, reposts: undefined })).toEqual(["progress", "sessions", "posts"]);
    expect(myProfileTabs({ weeks: [week(1)], sharedSessions: 1, reposts: 0 })).toEqual(["progress", "sessions", "posts"]);
    expect(myProfileTabs({ weeks: [week(null)], sharedSessions: 0, reposts: 2 })).toEqual(["posts", "reposts"]);
  });

  it("shows the full name when known, the user name otherwise", () => {
    expect(profileDisplayName({ displayName: "snvpey", firstName: "Alexis", lastName: "Hummel" })).toBe("Alexis Hummel");
    expect(profileDisplayName({ displayName: "snvpey", firstName: " ", lastName: null })).toBe("snvpey");
  });
});

describe("MyProfileScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows the counts and only the changes that are not zero", async () => {
    const { getByTestId, queryByTestId } = await renderScreen({
      followers: 4,
      following: 1,
      followersChange: 2,
      followingChange: 0,
      changeWindowDays: 7,
    });

    await waitFor(() => expect(within(getByTestId("my-profile-followers")).getByText("4")).toBeTruthy());
    expect(within(getByTestId("my-profile-followers")).getByText("abonnés")).toBeTruthy();
    expect(within(getByTestId("my-profile-following")).getByText("abonnement")).toBeTruthy();
    expect(getByTestId("my-profile-followers-change")).toBeTruthy();
    expect(getByTestId("my-profile-followers").props.accessibilityLabel).toBe("4 abonnés, 2 de plus sur 7 jours");
    expect(queryByTestId("my-profile-following-change")).toBeNull();
    expect(getByTestId("my-profile-sessions").props.accessibilityLabel).toBe("12 séances");
  });

  it("shows a loss", async () => {
    const { getByTestId } = await renderScreen({ ...NO_CHANGE, followers: 3, followersChange: -1 });
    expect(getByTestId("my-profile-followers").props.accessibilityLabel).toBe("3 abonnés, 1 de moins sur 7 jours");
  });

  it("shows the name, the @user name with the lock, and each counter and button opens its screen", async () => {
    const { getByTestId } = await renderScreen(NO_CHANGE);
    expect(getByTestId("my-profile-name").props.children).toBe("Alexis Hummel");
    expect(getByTestId("my-profile-username").props.children.join("")).toBe("@snvpey");

    fireEvent.press(getByTestId("my-profile-followers"));
    expect(mockNavigate).toHaveBeenCalledWith("SocialConnections", { initialTab: "followers" });
    fireEvent.press(getByTestId("my-profile-following"));
    expect(mockNavigate).toHaveBeenCalledWith("SocialConnections", { initialTab: "following" });
    fireEvent.press(getByTestId("my-profile-sessions"));
    expect(mockNavigate).toHaveBeenCalledWith("Performance");
    fireEvent.press(getByTestId("my-profile-edit"));
    expect(mockNavigate).toHaveBeenCalledWith("Settings", { screen: "ProfileHome", params: { initialTab: "identity" } });
    fireEvent.press(getByTestId("my-profile-find"));
    expect(mockNavigate).toHaveBeenCalledWith("UserSearch");
    fireEvent.press(getByTestId("my-profile-create"));
    expect(mockNavigate).toHaveBeenCalledWith("PostComposer");
    fireEvent.press(getByTestId("my-profile-search"));
    expect(mockNavigate).toHaveBeenLastCalledWith("UserSearch");
    fireEvent.press(getByTestId("my-profile-settings"));
    expect(mockNavigate).toHaveBeenCalledWith("Settings");
  });

  it("invites a new account instead of showing 0 sessions, with a + on the missing photo", async () => {
    const { getByTestId, queryByTestId, getByText } = await renderScreen(NO_CHANGE, { sessions: 0, weeks: [week(null)], shared: [] });

    await waitFor(() => expect(queryByTestId("my-profile-sessions")).toBeNull());
    expect(getByText(fr.profileDashboard.firstSession)).toBeTruthy();
    fireEvent.press(getByTestId("my-profile-first-session"));
    expect(mockNavigate).toHaveBeenCalledWith("Workouts");
    expect(getByTestId("my-profile-add-photo")).toBeTruthy();
    expect(getByTestId("my-profile-avatar").props.accessibilityLabel).toBe(fr.myProfile.addPhoto);
    // GYM-238: the invitation is the main button and the photo badge uses the accent.
    expect(StyleSheet.flatten(getByTestId("my-profile-add-photo").props.style).backgroundColor).toBe(lightTheme.accent);
    const firstSession = getByTestId("my-profile-first-session");
    const firstStyle = typeof firstSession.props.style === "function" ? firstSession.props.style({ pressed: false }) : firstSession.props.style;
    expect(StyleSheet.flatten(firstStyle).backgroundColor).toBe(lightTheme.accent);
  });

  it("hides empty tabs: a new account only has Posts", async () => {
    const { queryByTestId, getByTestId } = await renderScreen(NO_CHANGE, { sessions: 0, weeks: [week(null)], shared: [] });
    await waitFor(() => expect(queryByTestId("profile-tab-progress")).toBeNull());
    expect(queryByTestId("profile-tab-sessions")).toBeNull();
    expect(getByTestId("profile-tab-posts")).toBeTruthy();
    expect(getByTestId("my-posts-section")).toBeTruthy();
  });

  it("opens on Progrès, and Séances shows the grid of shared sessions that open their comments", async () => {
    const { getByTestId, findByTestId, queryByTestId } = await renderScreen(NO_CHANGE);
    expect(await findByTestId("this-week-card")).toBeTruthy();
    expect(getByTestId("profile-tab-progress").props.accessibilityState).toEqual({ selected: true });

    fireEvent.press(getByTestId("profile-tab-sessions"));
    expect(await findByTestId("shared-sessions-grid")).toBeTruthy();
    expect(within(getByTestId("shared-session-tile-s1")).getByText("Push day")).toBeTruthy();
    expect(within(getByTestId("shared-session-tile-s1")).getByText("1 h 00")).toBeTruthy();
    // No duration known: nothing instead of a 0.
    expect(getByTestId("shared-session-tile-s2").props.accessibilityLabel).toBe("Séance Jambes");
    expect(queryByTestId("my-profile-sessions-all")).toBeNull();
    fireEvent.press(getByTestId("shared-session-tile-s1"));
    expect(mockNavigate).toHaveBeenCalledWith("SessionComments", { sessionId: "s1" });

    fireEvent.press(getByTestId("profile-tab-posts"));
    expect(getByTestId("my-posts-section")).toBeTruthy();
  });

  it("shows the kudos received as a 4th counter, and leaves it out when none or unknown (GYM-235)", async () => {
    const withKudos = await renderScreen({ ...NO_CHANGE, kudosReceived: 3 });
    await waitFor(() => expect(within(withKudos.getByTestId("my-profile-kudos")).getByText("3")).toBeTruthy());
    expect(within(withKudos.getByTestId("my-profile-kudos")).getByText("bravos reçus")).toBeTruthy();
    expect(withKudos.getByTestId("my-profile-kudos").props.accessibilityLabel).toBe("3 bravos reçus");
    withKudos.unmount();

    const none = await renderScreen({ ...NO_CHANGE, kudosReceived: 0 });
    expect(none.queryByTestId("my-profile-kudos")).toBeNull();
    none.unmount();

    // Older backend without the field.
    const unknown = await renderScreen(NO_CHANGE);
    expect(unknown.queryByTestId("my-profile-kudos")).toBeNull();
  });

  it("adds the Repartages tab when something was reposted, and hides it otherwise (GYM-235)", async () => {
    const empty = await renderScreen(NO_CHANGE);
    await waitFor(() => expect(repostedBy).toHaveBeenCalledWith("snvpey", 0, 1));
    expect(empty.queryByTestId("profile-tab-reposts")).toBeNull();
    empty.unmount();

    const { findByTestId, getByTestId } = await renderScreen(NO_CHANGE, { reposts: 2 });
    fireEvent.press(await findByTestId("profile-tab-reposts"));
    expect(getByTestId("my-reposts-section")).toBeTruthy();
  });

  it("invites to write a bio when there is none, and opens the editor (GYM-218)", async () => {
    const { getByTestId, queryByTestId } = await renderScreen(NO_CHANGE);
    expect(queryByTestId("my-profile-bio")).toBeNull();
    expect(queryByTestId("bio-editor")).toBeNull();
    fireEvent.press(getByTestId("my-profile-write-bio"));
    expect(getByTestId("bio-editor")).toBeTruthy();
  });

  it("shows the bio with an edit button, and folds a long one behind « plus » (GYM-218, GYM-234)", async () => {
    (userService.getProfile as jest.Mock).mockResolvedValueOnce({
      id: "u1",
      email: "alexis@gymio.test",
      displayName: "snvpey",
      firstName: "Alexis",
      lastName: "Hummel",
      avatarUrl: null,
      bio: "Push, pull, jambes.",
    });
    const short = await renderScreen(NO_CHANGE);
    expect(short.getByTestId("my-profile-bio").props.children).toBe("Push, pull, jambes.");
    expect(short.getByTestId("my-profile-edit-bio")).toBeTruthy();
    expect(short.queryByTestId("my-profile-write-bio")).toBeNull();
    expect(short.queryByTestId("my-profile-bio-more")).toBeNull();
    short.unmount();

    const longBio = "Push, pull, jambes. ".repeat(6).trim();
    (userService.getProfile as jest.Mock).mockResolvedValueOnce({
      id: "u1",
      email: "alexis@gymio.test",
      displayName: "snvpey",
      firstName: null,
      lastName: null,
      avatarUrl: "https://cdn.test/a.jpg",
      bio: longBio,
    });
    const long = await renderScreen(NO_CHANGE);
    expect(long.getByTestId("my-profile-bio").props.numberOfLines).toBe(2);
    fireEvent.press(long.getByTestId("my-profile-bio-more"));
    expect(long.getByTestId("my-profile-bio").props.numberOfLines).toBeUndefined();
    expect(long.queryByTestId("my-profile-add-photo")).toBeNull();
    expect(long.getByTestId("my-profile-name").props.children).toBe("snvpey");
  });

  it("shows the Fonte total as a counter, and leaves it out when none yet (GYM-215)", async () => {
    (fonteService.getMine as jest.Mock).mockResolvedValue({ total: 120, earnedToday: 10, dailyCap: 50 });
    const withFonte = await renderScreen(NO_CHANGE);
    await waitFor(() => expect(within(withFonte.getByTestId("my-profile-fonte")).getByText("120")).toBeTruthy());
    expect(within(withFonte.getByTestId("my-profile-fonte")).getByText("Fonte")).toBeTruthy();
    expect(withFonte.getByTestId("my-profile-fonte").props.accessibilityLabel).toBe("120 Fonte au total");
    withFonte.unmount();

    (fonteService.getMine as jest.Mock).mockResolvedValue({ total: 0, earnedToday: 0, dailyCap: 50 });
    const none = await renderScreen(NO_CHANGE);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(none.queryByTestId("my-profile-fonte")).toBeNull();
  });
});
