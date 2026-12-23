// GYM-200: the notifications list (follows, requests, kudos, comments), unread dots, marked as
// read once shown, and each row opens where it belongs.
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/services/notificationService", () => ({
  ...jest.requireActual("@/services/notificationService"),
  notificationService: { list: jest.fn(), markSeen: jest.fn(async () => undefined) },
}));

import { notificationService } from "@/services/notificationService";
import { NotificationsScreen, notificationTypeColor } from "../NotificationsScreen";
import { lightTheme } from "@/theme/tokens";

const list = notificationService.list as jest.Mock;

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <NotificationsScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("NotificationsScreen (GYM-200)", () => {
  it("lists each kind, marks the unread ones, then marks all as read", async () => {
    list.mockResolvedValue({
      unreadCount: 1,
      items: [
        { type: "COMMENT", actorUsername: "Bea", actorAvatarUrl: null, at: "2026-12-20T12:00:00Z", sessionId: "s1", excerpt: "Bravo !", unread: true },
        { type: "FOLLOW_REQUEST", actorUsername: "Cam", actorAvatarUrl: null, at: "2026-12-19T12:00:00Z", sessionId: null, excerpt: null, unread: false },
        { type: "FOLLOWED", actorUsername: "Dan", actorAvatarUrl: null, at: "2026-12-18T12:00:00Z", sessionId: null, excerpt: null, unread: false },
      ],
    });
    const screen = renderScreen();

    expect(await screen.findByText("Bea a commenté ta séance")).toBeTruthy();
    expect(screen.getByText("Bravo !")).toBeTruthy();
    expect(screen.getByText("Cam veut te suivre")).toBeTruthy();
    expect(screen.getByText("Dan te suit")).toBeTruthy();
    expect(screen.getByTestId("notification-0-unread")).toBeTruthy();
    expect(screen.queryByTestId("notification-1-unread")).toBeNull();
    await waitFor(() => expect(notificationService.markSeen).toHaveBeenCalledTimes(1));

    fireEvent.press(screen.getByTestId("notification-0"));
    expect(mockNavigate).toHaveBeenCalledWith("SessionComments", { sessionId: "s1" });
    fireEvent.press(screen.getByTestId("notification-1"));
    expect(mockNavigate).toHaveBeenCalledWith("SocialConnections", { initialTab: "requests" });
    fireEvent.press(screen.getByTestId("notification-2"));
    expect(mockNavigate).toHaveBeenCalledWith("PublicProfile", { username: "Dan" });
  });

  it("says when there is nothing new", async () => {
    list.mockResolvedValue({ unreadCount: 0, items: [] });
    const screen = renderScreen();

    expect(await screen.findByText(fr.notifications.empty)).toBeTruthy();
    // GYM-238: the empty list offers to find accounts.
    fireEvent.press(screen.getByTestId("notifications-empty-action"));
    expect(mockNavigate).toHaveBeenCalledWith("UserSearch");
  });
});

describe("notificationTypeColor (GYM-238)", () => {
  it("gives each type its own color, the Bravo in positive, never the accent", () => {
    const colors = (["FOLLOWED", "FOLLOW_REQUEST", "KUDOS", "COMMENT"] as const).map((type) => notificationTypeColor(type, lightTheme));
    expect(new Set(colors).size).toBe(4);
    expect(notificationTypeColor("KUDOS", lightTheme)).toBe(lightTheme.positive);
    expect(colors).not.toContain(lightTheme.accent);
  });
});
