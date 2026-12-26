// GYM-224: « À découvrir » on Home. Posts of accounts not followed with « Suivre » on the author,
// hidden when empty or once the user follows 3 accounts.
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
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
jest.mock("expo-haptics", () => ({ impactAsync: jest.fn(async () => undefined), ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true, isReducedMotion: () => true }));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/network/useNetworkStatus", () => ({ useNetworkStatus: () => ({ isOffline: false }) }));
jest.mock("@/utils/alert", () => ({ showAlert: jest.fn() }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/socialService", () => ({
  ...jest.requireActual("@/services/socialService"),
  socialService: { getFollowStats: jest.fn(), follow: jest.fn() },
}));
jest.mock("@/services/postService", () => ({
  ...jest.requireActual("@/services/postService"),
  postService: { discover: jest.fn() },
}));

import { socialService } from "@/services/socialService";
import { postService } from "@/services/postService";
import { HomeDiscoverSection } from "../HomeDiscoverSection";

const getFollowStats = socialService.getFollowStats as jest.Mock;
const follow = socialService.follow as jest.Mock;
const discover = postService.discover as jest.Mock;

function stats(following: number) {
  return { followers: 0, following, followersChange: 0, followingChange: 0, changeWindowDays: 7 };
}

function note(id: string, authorUsername: string, body: string) {
  return {
    id,
    type: "NOTE",
    authorUsername,
    authorAvatarUrl: null,
    title: null,
    subtitle: null,
    body,
    imageUrl: null,
    visibility: "PUBLIC",
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: null,
    readingMinutes: null,
  };
}

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <HomeDiscoverSection />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("HomeDiscoverSection (GYM-224)", () => {
  it("shows the posts with Suivre on their author; the card opens the post, the author their profile", async () => {
    getFollowStats.mockResolvedValue(stats(0));
    discover.mockResolvedValue({ content: [note("p1", "Lea", "Squat 5x5"), note("p2", "Lea", "Jambes")], number: 0, last: true, totalElements: 2 });
    follow.mockResolvedValue({ relation: "FOLLOWING" });
    const screen = renderSection();

    expect(await screen.findByText("Squat 5x5")).toBeTruthy();
    expect(screen.getByText(fr.home.discoverTitle)).toBeTruthy();
    expect(screen.getAllByText("Suivre Lea")).toHaveLength(2);

    fireEvent.press(screen.getByText("Squat 5x5"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "PostDetail", params: { postId: "p1" }, initial: false });
    fireEvent.press(screen.getAllByText("Lea")[0]);
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "PublicProfile", params: { username: "Lea" }, initial: false });

    // Followed: the buttons of that author go, the posts stay until the next visit.
    fireEvent.press(screen.getByTestId("discover-follow-p1"));
    await waitFor(() => expect(screen.queryByText("Suivre Lea")).toBeNull(), { timeout: 3000 });
    expect(follow).toHaveBeenCalledWith("Lea");
    expect(screen.getByText("Jambes")).toBeTruthy();
  });

  it("loads more posts on demand", async () => {
    getFollowStats.mockResolvedValue(stats(2));
    discover
      .mockResolvedValueOnce({ content: [note("p1", "Lea", "Squat 5x5")], number: 0, last: false, totalElements: 2 })
      .mockResolvedValueOnce({ content: [note("p2", "Tom", "Jambes")], number: 1, last: true, totalElements: 2 });
    const screen = renderSection();
    fireEvent.press(await screen.findByTestId("home-discover-more"));
    expect(await screen.findByText("Jambes")).toBeTruthy();
    expect(discover).toHaveBeenLastCalledWith(1, 10);
  });

  it("is hidden when there is nothing to discover", async () => {
    getFollowStats.mockResolvedValue(stats(0));
    discover.mockResolvedValue({ content: [], number: 0, last: true, totalElements: 0 });
    const screen = renderSection();
    await waitFor(() => expect(discover).toHaveBeenCalled());
    expect(screen.queryByTestId("home-discover")).toBeNull();
  });

  it("is hidden, without asking, once the user follows 3 accounts", async () => {
    getFollowStats.mockResolvedValue(stats(3));
    const screen = renderSection();
    await waitFor(() => expect(getFollowStats).toHaveBeenCalled());
    expect(screen.queryByTestId("home-discover")).toBeNull();
    expect(discover).not.toHaveBeenCalled();
  });

  it("shows the « Compte GymIo » badge on the posts of a GymIo demo account only (GYM-233)", async () => {
    getFollowStats.mockResolvedValue(stats(0));
    discover.mockResolvedValue({
      content: [{ ...note("p1", "GymIo_Force", "Squat 5x5"), authorDemo: true }, note("p2", "Lea", "Jambes")],
      number: 0,
      last: true,
      totalElements: 2,
    });
    const screen = renderSection();

    expect(await screen.findByTestId("post-demo-badge-p1")).toBeTruthy();
    expect(screen.queryByTestId("post-demo-badge-p2")).toBeNull();
    expect(screen.getAllByText(fr.social.demoBadge)).toHaveLength(1);
  });
});
