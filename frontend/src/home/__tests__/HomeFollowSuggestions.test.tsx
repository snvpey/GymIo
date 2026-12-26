// GYM-224: « Personnes à suivre » on Home. The row is hidden when there is nobody to suggest or
// once the user follows enough accounts; a followed card leaves the row; cards open profiles.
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
jest.mock("@/utils/alert", () => ({ showAlert: jest.fn() }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/socialService", () => ({
  ...jest.requireActual("@/services/socialService"),
  socialService: { getFollowStats: jest.fn(), getSuggestions: jest.fn(), follow: jest.fn() },
}));

import { socialService } from "@/services/socialService";
import { showAlert } from "@/utils/alert";
import { HomeFollowSuggestions, showsSuggestions } from "../HomeFollowSuggestions";

const getFollowStats = socialService.getFollowStats as jest.Mock;
const getSuggestions = socialService.getSuggestions as jest.Mock;
const follow = socialService.follow as jest.Mock;

const LEA = { username: "Lea", avatarUrl: null, bio: "Jambes le lundi." };
const TOM = { username: "Tom", avatarUrl: null, bio: null };

function stats(following: number) {
  return { followers: 0, following, followersChange: 0, followingChange: 0, changeWindowDays: 7 };
}

function renderRow() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <HomeFollowSuggestions />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("showsSuggestions", () => {
  it("is offered under 3 follows, not while unknown", () => {
    expect(showsSuggestions(undefined)).toBe(false);
    expect(showsSuggestions(0)).toBe(true);
    expect(showsSuggestions(2)).toBe(true);
    expect(showsSuggestions(3)).toBe(false);
  });
});

describe("HomeFollowSuggestions (GYM-224)", () => {
  it("shows the suggested accounts with their bio; a card opens the profile, the header the search", async () => {
    getFollowStats.mockResolvedValue(stats(0));
    getSuggestions.mockResolvedValue([LEA, TOM]);
    const screen = renderRow();

    expect(await screen.findByTestId("suggestion-Lea")).toBeTruthy();
    expect(screen.getByText("@Lea")).toBeTruthy();
    expect(screen.getByText("Jambes le lundi.")).toBeTruthy();
    expect(screen.getByTestId("suggestion-Tom").props.accessibilityLabel).toBe("Tom");
    expect(screen.getByText(fr.home.suggestionsTitle)).toBeTruthy();

    fireEvent.press(screen.getByTestId("suggestion-Lea"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "PublicProfile", params: { username: "Lea" }, initial: false });
    fireEvent.press(screen.getByText(fr.home.suggestionsTitle));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "UserSearch", params: {}, initial: false });
  });

  it("removes a card once its account is followed", async () => {
    getFollowStats.mockResolvedValue(stats(1));
    getSuggestions.mockResolvedValue([LEA, TOM]);
    follow.mockResolvedValue({ relation: "FOLLOWING" });
    const screen = renderRow();

    fireEvent.press(await screen.findByTestId("suggestion-follow-Lea"));
    await waitFor(() => expect(screen.queryByTestId("suggestion-Lea")).toBeNull(), { timeout: 3000 });
    expect(follow).toHaveBeenCalledWith("Lea");
    expect(screen.getByTestId("suggestion-Tom")).toBeTruthy();
  });

  it("keeps the card and says so when following fails", async () => {
    getFollowStats.mockResolvedValue(stats(0));
    getSuggestions.mockResolvedValue([LEA]);
    follow.mockRejectedValue(new Error("offline"));
    const screen = renderRow();

    fireEvent.press(await screen.findByTestId("suggestion-follow-Lea"));
    await waitFor(() => expect(showAlert).toHaveBeenCalledWith(fr.social.followError));
    expect(screen.getByTestId("suggestion-Lea")).toBeTruthy();
  });

  it("is hidden when there is nobody to suggest", async () => {
    getFollowStats.mockResolvedValue(stats(0));
    getSuggestions.mockResolvedValue([]);
    const screen = renderRow();
    await waitFor(() => expect(getSuggestions).toHaveBeenCalled());
    expect(screen.queryByTestId("home-follow-suggestions")).toBeNull();
  });

  it("is hidden, without even asking, once the user follows 3 accounts", async () => {
    getFollowStats.mockResolvedValue(stats(3));
    const screen = renderRow();
    await waitFor(() => expect(getFollowStats).toHaveBeenCalled());
    expect(screen.queryByTestId("home-follow-suggestions")).toBeNull();
    expect(getSuggestions).not.toHaveBeenCalled();
  });

  it("shows the « Compte GymIo » badge on a GymIo demo account only (GYM-233)", async () => {
    getFollowStats.mockResolvedValue(stats(0));
    getSuggestions.mockResolvedValue([{ ...LEA, username: "GymIo_Force", demo: true }, TOM]);
    const screen = renderRow();

    expect(await screen.findByTestId("suggestion-demo-badge-GymIo_Force")).toBeTruthy();
    expect(screen.getByText(fr.social.demoBadge)).toBeTruthy();
    expect(screen.getByTestId("suggestion-GymIo_Force").props.accessibilityLabel).toBe(
      `GymIo_Force, ${fr.social.demoBadge}, Jambes le lundi.`,
    );
    expect(screen.queryByTestId("suggestion-demo-badge-Tom")).toBeNull();
  });
});
