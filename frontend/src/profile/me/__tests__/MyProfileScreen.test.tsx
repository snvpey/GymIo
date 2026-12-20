// GYM-214: the Profil tab shows the followers and follows with their change over 7 days: a green
// up arrow when accounts were gained, a red down arrow when some were lost, nothing when unchanged.
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import type { FollowStats } from "@/services/socialService";
import { followChange } from "../followStats";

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
jest.mock("@/profile/posts/MyPostsSection", () => ({ MyPostsSection: () => null }));
jest.mock("../MySharedSessionsSection", () => ({ MySharedSessionsSection: () => null }));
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
  },
}));

import { socialService } from "@/services/socialService";
import { userService } from "@/services/userService";
import { MyProfileScreen } from "../MyProfileScreen";

const getFollowStats = socialService.getFollowStats as jest.Mock;

async function renderScreen(stats: FollowStats) {
  getFollowStats.mockResolvedValue(stats);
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
  await screen.findByText(fr.myProfile.privateProfile);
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

describe("MyProfileScreen", () => {
  beforeEach(() => mockNavigate.mockClear());

  it("shows the counts and only the changes that are not zero", async () => {
    const { getByText, getByTestId, queryByTestId } = await renderScreen({
      followers: 4,
      following: 1,
      followersChange: 2,
      followingChange: 0,
      changeWindowDays: 7,
    });

    expect(getByText("4 abonnés")).toBeTruthy();
    expect(getByText("1 abonnement")).toBeTruthy();
    expect(getByTestId("my-profile-followers-change")).toBeTruthy();
    expect(getByTestId("my-profile-followers").props.accessibilityLabel).toBe("4 abonnés, 2 de plus sur 7 jours");
    expect(queryByTestId("my-profile-following-change")).toBeNull();
  });

  it("shows a loss", async () => {
    const { getByTestId } = await renderScreen({
      followers: 3,
      following: 0,
      followersChange: -1,
      followingChange: 0,
      changeWindowDays: 7,
    });
    expect(getByTestId("my-profile-followers").props.accessibilityLabel).toBe("3 abonnés, 1 de moins sur 7 jours");
  });

  it("opens the followers inside the tab and invites to add a photo", async () => {
    const { getByTestId, getByText } = await renderScreen({
      followers: 0,
      following: 0,
      followersChange: 0,
      followingChange: 0,
      changeWindowDays: 7,
    });

    fireEvent.press(getByTestId("my-profile-followers"));
    expect(mockNavigate).toHaveBeenCalledWith("SocialConnections", { initialTab: "followers" });
    expect(getByText(fr.myProfile.addPhoto)).toBeTruthy();
    expect(getByText(fr.myProfile.privateProfile)).toBeTruthy();

    fireEvent.press(getByTestId("my-profile-edit"));
    expect(mockNavigate).toHaveBeenCalledWith("Settings", { screen: "ProfileHome", params: { initialTab: "identity" } });
  });

  it("invites to write a bio when there is none, and opens the editor (GYM-218)", async () => {
    const { getByTestId, queryByTestId } = await renderScreen({
      followers: 0,
      following: 0,
      followersChange: 0,
      followingChange: 0,
      changeWindowDays: 7,
    });
    expect(queryByTestId("my-profile-bio")).toBeNull();
    expect(queryByTestId("bio-editor")).toBeNull();
    fireEvent.press(getByTestId("my-profile-write-bio"));
    expect(getByTestId("bio-editor")).toBeTruthy();
  });

  it("shows the bio with an edit button (GYM-218)", async () => {
    (userService.getProfile as jest.Mock).mockResolvedValueOnce({
      id: "u1",
      email: "alexis@gymio.test",
      displayName: "snvpey",
      firstName: "Alexis",
      lastName: "Hummel",
      avatarUrl: null,
      bio: "Push, pull, jambes.",
    });
    const { getByTestId, queryByTestId } = await renderScreen({
      followers: 0,
      following: 0,
      followersChange: 0,
      followingChange: 0,
      changeWindowDays: 7,
    });
    expect(getByTestId("my-profile-bio").props.children).toBe("Push, pull, jambes.");
    expect(getByTestId("my-profile-edit-bio")).toBeTruthy();
    expect(queryByTestId("my-profile-write-bio")).toBeNull();
  });
});
