// GYM-200: the Home header has Publier, Recherche and Notifications (44 pt, VoiceOver labels),
// the unread count on the bell. GYM-203 adds Messages with its own unread count.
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
jest.mock("@/services/messageService", () => ({
  ...jest.requireActual("@/services/messageService"),
  messageService: { unreadCount: jest.fn() },
}));

import { notificationService, unreadBadge } from "@/services/notificationService";
import { messageService } from "@/services/messageService";
import { HomeHeaderActions } from "../HomeHeaderActions";

const unreadCount = notificationService.unreadCount as jest.Mock;
const unreadMessages = messageService.unreadCount as jest.Mock;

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

beforeEach(() => {
  jest.clearAllMocks();
  unreadMessages.mockResolvedValue(0);
});

describe("unreadBadge", () => {
  it("shows nothing at 0 or unknown, caps at 9+", () => {
    expect(unreadBadge(0)).toBeNull();
    expect(unreadBadge(undefined)).toBeNull();
    expect(unreadBadge(3)).toBe("3");
    expect(unreadBadge(12)).toBe("9+");
  });
});

describe("HomeHeaderActions (GYM-200)", () => {
  it("has four labelled 44 pt buttons and no badge at 0", async () => {
    unreadCount.mockResolvedValue(0);
    const screen = renderHeader();

    for (const id of ["home-header-publish", "home-header-search", "home-header-messages", "home-header-notifications"]) {
      const button = screen.getByTestId(id);
      const style = Array.isArray(button.props.style) ? Object.assign({}, ...button.props.style) : button.props.style;
      expect(style).toMatchObject({ width: 44, height: 44 });
      expect(button.props.accessibilityLabel).toBeTruthy();
    }
    expect(screen.getByTestId("home-header-publish").props.accessibilityLabel).toBe(fr.homeHeader.publish);
    expect(screen.getByTestId("home-header-messages").props.accessibilityLabel).toBe(fr.homeHeader.messages);
    expect(screen.queryByTestId("home-header-badge")).toBeNull();
    expect(screen.queryByTestId("home-header-messages-badge")).toBeNull();
  });

  it("shows the unread messages and opens the conversations (GYM-203)", async () => {
    unreadCount.mockResolvedValue(0);
    unreadMessages.mockResolvedValue(2);
    const screen = renderHeader();

    expect(await screen.findByTestId("home-header-messages-badge")).toBeTruthy();
    expect(screen.getByTestId("home-header-messages").props.accessibilityLabel).toBe("Messages, 2 non lus");
    fireEvent.press(screen.getByTestId("home-header-messages"));
    expect(mockNavigate).toHaveBeenCalledWith("Profile", { screen: "Conversations", params: {}, initial: false });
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
