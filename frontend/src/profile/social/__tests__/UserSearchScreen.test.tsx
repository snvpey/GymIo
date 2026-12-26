// GYM-230: without the global top bar, the account search shows its own indicator while it loads.
import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@react-navigation/native", () => ({ useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }) }));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/services/socialService", () => ({ SEARCH_MIN_LENGTH: 2, socialService: { search: jest.fn() } }));

import { socialService } from "@/services/socialService";
import { UserSearchScreen } from "../UserSearchScreen";

describe("UserSearchScreen", () => {
  it("shows a local indicator while the first results load, then the results", async () => {
    let resolve: (value: { username: string; avatarUrl: null }[]) => void = () => {};
    (socialService.search as jest.Mock).mockReturnValue(new Promise((r) => (resolve = r)));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const screen = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <UserSearchScreen />
        </ThemeProvider>
      </QueryClientProvider>,
    );

    fireEvent.changeText(screen.getByTestId("user-search-input"), "bea");
    // The search waits for the 300 ms debounce, then loads.
    expect(await screen.findByTestId("user-search-loading", {}, { timeout: 4000 })).toBeTruthy();

    await act(async () => resolve([{ username: "bea", avatarUrl: null }]));
    await waitFor(() => expect(screen.queryByTestId("user-search-loading")).toBeNull(), { timeout: 4000 });
    expect(screen.getByTestId("user-search-result-bea")).toBeTruthy();
    screen.unmount();
    client.clear();
  }, 15000);

  it("shows the « Compte GymIo » badge on a GymIo demo account in the results (GYM-233)", async () => {
    (socialService.search as jest.Mock).mockResolvedValue([
      { username: "GymIo_Force", avatarUrl: null, demo: true },
      { username: "GymIo_Fan", avatarUrl: null, demo: false },
    ]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const screen = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <UserSearchScreen />
        </ThemeProvider>
      </QueryClientProvider>,
    );

    fireEvent.changeText(screen.getByTestId("user-search-input"), "gymio");
    expect(await screen.findByTestId("user-search-demo-badge-GymIo_Force", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByTestId("user-search-result-GymIo_Fan")).toBeTruthy();
    expect(screen.queryByTestId("user-search-demo-badge-GymIo_Fan")).toBeNull();
    screen.unmount();
    client.clear();
  }, 15000);
});
