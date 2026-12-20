// GYM-203: conversations with unread counts, a new conversation only with mutual follows, the
// conversation screen (send, report, block cuts it, read-only without a mutual follow).
import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
let mockParams: Record<string, unknown> = {};
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
  useRoute: () => ({ key: "k", name: "Conversation", params: mockParams }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/utils/alert", () => ({ showAlert: jest.fn() }));
jest.mock("@/services/socialService", () => ({
  socialService: { following: jest.fn(), followers: jest.fn(), block: jest.fn(async () => undefined) },
}));
jest.mock("@/services/messageService", () => ({
  ...jest.requireActual("@/services/messageService"),
  messageService: {
    conversations: jest.fn(),
    open: jest.fn(),
    messages: jest.fn(),
    send: jest.fn(),
    report: jest.fn(async () => undefined),
    unreadCount: jest.fn(async () => 0),
  },
}));

import { messageService, mutualFollows } from "@/services/messageService";
import { socialService } from "@/services/socialService";
import { showAlert } from "@/utils/alert";
import { ConversationsScreen } from "../ConversationsScreen";
import { ConversationScreen } from "../ConversationScreen";

const alertMock = showAlert as jest.Mock;
const conversation = {
  id: "c1",
  username: "Bea",
  avatarUrl: null,
  lastMessage: "Séance demain ?",
  lastMessageAt: "2026-12-20T10:00:00Z",
  lastMessageMine: false,
  unreadCount: 2,
  canSend: true,
};

function wrap(node: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity, refetchInterval: false }, mutations: { gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>{node}</ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
});

describe("mutualFollows", () => {
  it("keeps the accounts followed that follow back, sorted, case ignored", () => {
    const following = [{ username: "Zoe", avatarUrl: null }, { username: "bea", avatarUrl: null }, { username: "Max", avatarUrl: null }];
    const followers = [{ username: "Bea", avatarUrl: null }, { username: "Zoe", avatarUrl: null }, { username: "Ana", avatarUrl: null }];
    expect(mutualFollows(following, followers).map((p) => p.username)).toEqual(["bea", "Zoe"]);
  });
});

describe("ConversationsScreen", () => {
  it("lists conversations with the unread count and opens one", async () => {
    (messageService.conversations as jest.Mock).mockResolvedValue([conversation]);
    const screen = wrap(<ConversationsScreen />);
    expect(await screen.findByText("Séance demain ?")).toBeTruthy();
    expect(screen.getByTestId("conversation-c1-unread")).toBeTruthy();
    fireEvent.press(screen.getByTestId("conversation-c1"));
    expect(mockNavigate).toHaveBeenCalledWith("Conversation", { conversationId: "c1", username: "Bea" });
  });

  it("starts a conversation with a mutual follow only", async () => {
    (messageService.conversations as jest.Mock).mockResolvedValue([]);
    (socialService.following as jest.Mock).mockResolvedValue([{ username: "Bea", avatarUrl: null }, { username: "Max", avatarUrl: null }]);
    (socialService.followers as jest.Mock).mockResolvedValue([{ username: "Bea", avatarUrl: null }]);
    (messageService.open as jest.Mock).mockResolvedValue({ ...conversation, lastMessage: null, unreadCount: 0 });
    const screen = wrap(<ConversationsScreen />);

    fireEvent.press(await screen.findByText(fr.messages.empty).then(() => screen.getAllByText(fr.messages.new)[0]));
    expect(await screen.findByTestId("new-message-Bea")).toBeTruthy();
    expect(screen.queryByTestId("new-message-Max")).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId("new-message-Bea")));
    expect(messageService.open).toHaveBeenCalledWith("Bea");
    expect(mockNavigate).toHaveBeenCalledWith("Conversation", { conversationId: "c1", username: "Bea" });
  });
});

describe("ConversationScreen", () => {
  it("shows the messages and sends one", async () => {
    mockParams = { conversationId: "c1", username: "Bea" };
    (messageService.messages as jest.Mock).mockResolvedValue({
      conversation,
      messages: [{ id: "m1", body: "Séance demain ?", createdAt: "2026-12-20T10:00:00Z", mine: false }],
    });
    (messageService.send as jest.Mock).mockResolvedValue({ id: "m2", body: "Oui", createdAt: "2026-12-20T10:01:00Z", mine: true });
    const screen = wrap(<ConversationScreen />);

    expect(await screen.findByText("Séance demain ?")).toBeTruthy();
    fireEvent.changeText(screen.getByTestId("conversation-input"), "Oui");
    await act(async () => fireEvent.press(screen.getByTestId("conversation-send")));
    expect(messageService.send).toHaveBeenCalledWith("c1", "Oui");
  });

  it("reports a message of the other account after confirmation", async () => {
    mockParams = { conversationId: "c1" };
    (messageService.messages as jest.Mock).mockResolvedValue({
      conversation,
      messages: [{ id: "m1", body: "Spam", createdAt: "2026-12-20T10:00:00Z", mine: false }],
    });
    const screen = wrap(<ConversationScreen />);
    fireEvent(await screen.findByTestId("message-m1"), "longPress");
    const menu = alertMock.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(menu.map((b) => b.text)).toEqual([fr.messages.report, fr.social.blockAuthor, fr.common.cancel]);
    menu[0].onPress!();
    const confirm = alertMock.mock.calls[1][2] as { text: string; onPress?: () => void }[];
    await act(async () => confirm.find((b) => b.text === fr.messages.report)!.onPress!());
    await waitFor(() => expect(messageService.report).toHaveBeenCalledWith("m1"));
  });

  it("is read-only once the follow is no longer mutual", async () => {
    mockParams = { conversationId: "c1" };
    (messageService.messages as jest.Mock).mockResolvedValue({ conversation: { ...conversation, canSend: false }, messages: [] });
    const screen = wrap(<ConversationScreen />);
    expect(await screen.findByTestId("conversation-readonly")).toBeTruthy();
    expect(screen.queryByTestId("conversation-input")).toBeNull();
  });
});
