// GYM-235: Repartages tab of one's profile, with the cards of the home feed.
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
jest.mock("expo-haptics", () => ({}));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/network/useNetworkStatus", () => ({ useNetworkStatus: () => ({ isOffline: false }) }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/postService", () => ({
  ...jest.requireActual("@/services/postService"),
  postService: { repostedBy: jest.fn() },
}));

import { postService } from "@/services/postService";
import { MyRepostsSection } from "../MyRepostsSection";

const repostedBy = postService.repostedBy as jest.Mock;

function post(id: string, authorUsername: string, body: string) {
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
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <MyRepostsSection username="snvpey" />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("MyRepostsSection (GYM-235)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("lists the reposted posts; a post opens its detail and its author opens their profile", async () => {
    repostedBy.mockResolvedValue({
      content: [post("p2", "Lea", "Squat 5x5"), post("p1", "Tom", "Jambes faites")],
      number: 0,
      last: true,
      totalElements: 2,
    });
    const screen = renderSection();
    expect(await screen.findByText("Squat 5x5")).toBeTruthy();
    expect(screen.getByText("Jambes faites")).toBeTruthy();
    expect(repostedBy).toHaveBeenCalledWith("snvpey", 0, 20);
    expect(screen.queryByTestId("my-profile-reposts-more")).toBeNull();

    fireEvent.press(screen.getByText("Squat 5x5"));
    expect(mockNavigate).toHaveBeenCalledWith("PostDetail", { postId: "p2" });
    fireEvent.press(screen.getByText("Tom"));
    expect(mockNavigate).toHaveBeenCalledWith("PublicProfile", { username: "Tom" });
  });

  it("loads the next page on demand", async () => {
    repostedBy
      .mockResolvedValueOnce({ content: [post("p2", "Lea", "Squat 5x5")], number: 0, last: false, totalElements: 2 })
      .mockResolvedValueOnce({ content: [post("p1", "Tom", "Jambes faites")], number: 1, last: true, totalElements: 2 });
    const screen = renderSection();
    fireEvent.press(await screen.findByTestId("my-profile-reposts-more"));
    expect(await screen.findByText("Jambes faites")).toBeTruthy();
    expect(repostedBy).toHaveBeenLastCalledWith("snvpey", 1, 20);
  });

  it("offers to retry when the list cannot be loaded", async () => {
    repostedBy.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ content: [], number: 0, last: true, totalElements: 0 });
    const screen = renderSection();
    fireEvent.press(await screen.findByText(fr.common.retry));
    expect(repostedBy).toHaveBeenCalledTimes(2);
  });
});
