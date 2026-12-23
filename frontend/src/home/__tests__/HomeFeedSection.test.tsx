// GYM-201: the home feed mixes shared sessions, articles and notes, most recent first, page by
// page; posts and profiles open in the Profil tab's stack.
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import type { HomeFeedPage } from "@/services/socialService";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/network/useNetworkStatus", () => ({ useNetworkStatus: () => ({ isOffline: false }) }));
jest.mock("@/services/muscleService", () => ({ muscleService: { listAll: jest.fn(async () => []) } }));
jest.mock("@/profile/social/FeedCard", () => {
  const { Text } = jest.requireActual("react-native");
  return { FeedCard: ({ item }: { item: { workoutName: string } }) => <Text>{`séance ${item.workoutName}`}</Text> };
});
jest.mock("../FirstSessionCelebration", () => {
  const { Text } = jest.requireActual("react-native");
  return { FirstSessionCelebration: () => <Text>fête</Text> };
});
jest.mock("@/services/socialService", () => ({
  ...jest.requireActual("@/services/socialService"),
  socialService: { getHomeFeed: jest.fn() },
}));

import { socialService } from "@/services/socialService";
import { HomeFeedSection, homeFeedKey } from "../HomeFeedSection";

const getHomeFeed = socialService.getHomeFeed as jest.Mock;

const basePost = {
  authorUsername: "Bea",
  authorAvatarUrl: null,
  subtitle: null,
  imageUrl: null,
  visibility: "FOLLOWERS" as const,
  createdAt: "2026-12-20T10:00:00Z",
  updatedAt: null,
  mine: false,
};

const firstPage: HomeFeedPage = {
  items: [
    {
      kind: "POST",
      at: "2026-12-20T12:00:00Z",
      session: null,
      post: { ...basePost, id: "a1", type: "ARTICLE", title: "Mon programme", body: "...", readingMinutes: 3 },
    },
    {
      kind: "SESSION",
      at: "2026-12-20T11:00:00Z",
      session: { sessionId: "s1", workoutName: "Push day" } as never,
      post: null,
    },
  ],
  nextBefore: "2026-12-20T11:00:00Z",
};
const secondPage: HomeFeedPage = {
  items: [
    {
      kind: "POST",
      at: "2026-12-20T10:00:00Z",
      session: null,
      post: { ...basePost, id: "n1", type: "NOTE", title: null, body: "Jambes faites", readingMinutes: null },
    },
  ],
  nextBefore: null,
};

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <HomeFeedSection />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("HomeFeedSection (GYM-201)", () => {
  it("shows articles and sessions, then the next page with « Voir plus »", async () => {
    getHomeFeed.mockImplementation(async (before: string | null) => (before ? secondPage : firstPage));
    const screen = renderSection();

    expect(await screen.findByText("Mon programme")).toBeTruthy();
    expect(screen.getByText("séance Push day")).toBeTruthy();
    expect(screen.queryByText("Jambes faites")).toBeNull();

    fireEvent.press(screen.getByTestId("home-feed-more"));
    expect(await screen.findByText("Jambes faites")).toBeTruthy();
    expect(getHomeFeed).toHaveBeenLastCalledWith("2026-12-20T11:00:00Z", expect.any(Number));
    expect(screen.queryByTestId("home-feed-more")).toBeNull();
  });

  it("opens a post in the Profil tab", async () => {
    getHomeFeed.mockResolvedValue(firstPage);
    const screen = renderSection();

    fireEvent.press(await screen.findByTestId("article-card-a1"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "PostDetail", params: { postId: "a1" }, initial: false });
  });

  it("invites to find accounts when the feed is empty", async () => {
    getHomeFeed.mockResolvedValue({ items: [], nextBefore: null });
    const screen = renderSection();

    fireEvent.press(await screen.findByText(fr.social.searchAction));
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "UserSearch", params: {}, initial: false }),
    );
  });

  it("keys cards by source so a session and a post never collide", () => {
    expect(homeFeedKey(firstPage.items[0])).toBe("post-a1");
    expect(homeFeedKey(firstPage.items[1])).toBe("session-s1");
  });

  it("shows a repost under « X a repartagé », next to its original (GYM-222)", async () => {
    const note = { ...basePost, id: "n2", type: "NOTE" as const, title: null, body: "Squat 5x5", readingMinutes: null };
    getHomeFeed.mockResolvedValue({
      items: [
        { kind: "REPOST", at: "2026-12-20T13:00:00Z", session: null, post: note, repostedBy: "Chloe" },
        { kind: "POST", at: "2026-12-20T10:00:00Z", session: null, post: note },
      ],
      nextBefore: null,
    } satisfies HomeFeedPage);
    const screen = renderSection();

    expect(await screen.findByText("Chloe a repartagé")).toBeTruthy();
    expect(screen.getAllByText("Squat 5x5")).toHaveLength(2);
    expect(homeFeedKey({ kind: "REPOST", at: "x", session: null, post: note, repostedBy: "Chloe" })).toBe("repost-n2");

    fireEvent.press(screen.getByText("Chloe a repartagé"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", {
      screen: "PublicProfile",
      params: { username: "Chloe" },
      initial: false,
    });
  });

  it("puts the first-session celebration under the user's own session only (GYM-241)", async () => {
    getHomeFeed.mockResolvedValueOnce({
      items: [
        { kind: "SESSION", at: "2026-12-20T12:00:00Z", session: { sessionId: "o1", workoutName: "Autre", mine: false } as never, post: null },
        { kind: "SESSION", at: "2026-12-20T11:00:00Z", session: { sessionId: "m1", workoutName: "Moi", mine: true } as never, post: null },
      ],
      nextBefore: null,
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const screen = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <HomeFeedSection />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByText("séance Moi")).toBeTruthy();
    expect(screen.getAllByText("fête")).toHaveLength(1);
  });
});
