// GYM-200: the Home header has Publier, Recherche and Notifications (44 pt, VoiceOver labels),
// the unread count on the bell, and no Messages button until GYM-203.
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
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/notificationService", () => ({
  ...jest.requireActual("@/services/notificationService"),
  notificationService: { unreadCount: jest.fn() },
}));

import { notificationService, unreadBadge } from "@/services/notificationService";
import { HomeHeaderActions } from "../HomeHeaderActions";

const unreadCount = notificationService.unreadCount as jest.Mock;

function renderHeader() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, refetchInterval: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <HomeHeaderActions />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("unreadBadge", () => {
  it("shows nothing at 0 or unknown, caps at 9+", () => {
    expect(unreadBadge(0)).toBeNull();
    expect(unreadBadge(undefined)).toBeNull();
    expect(unreadBadge(3)).toBe("3");
    expect(unreadBadge(12)).toBe("9+");
  });
});

describe("HomeHeaderActions (GYM-200)", () => {
  it("has three labelled 44 pt buttons and no Messages button", async () => {
    unreadCount.mockResolvedValue(0);
    const screen = renderHeader();

    for (const id of ["home-header-publish", "home-header-search", "home-header-notifications"]) {
      const button = screen.getByTestId(id);
      const style = Array.isArray(button.props.style) ? Object.assign({}, ...button.props.style) : button.props.style;
      expect(style).toMatchObject({ width: 44, height: 44 });
      expect(button.props.accessibilityLabel).toBeTruthy();
    }
    expect(screen.getByTestId("home-header-publish").props.accessibilityLabel).toBe(fr.homeHeader.publish);
    expect(screen.queryByTestId("home-header-messages")).toBeNull();
    expect(screen.queryByTestId("home-header-badge")).toBeNull();
  });

  it("shows the unread count and opens the screens in the Profil tab", async () => {
    unreadCount.mockResolvedValue(4);
    const screen = renderHeader();

    expect(await screen.findByText("4")).toBeTruthy();
    expect(screen.getByTestId("home-header-notifications").props.accessibilityLabel).toBe("Notifications, 4 non lues");

    fireEvent.press(screen.getByTestId("home-header-notifications"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "Notifications", params: {}, initial: false });
    fireEvent.press(screen.getByTestId("home-header-publish"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "PostComposer", params: {}, initial: false });
    fireEvent.press(screen.getByTestId("home-header-search"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "UserSearch", params: {}, initial: false });
  });
});
