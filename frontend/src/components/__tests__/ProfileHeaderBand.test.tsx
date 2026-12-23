// GYM-229: the clock never sits on top of the content, and the band behind the avatar button only
// shows once the content has scrolled.
import React from "react";
import { act, render, renderHook } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@react-navigation/native", () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("@/services/userService", () => ({ userService: { getProfile: jest.fn(() => new Promise(() => {})) } }));
jest.mock("@/components/TopBanners", () => ({ useDeviceInsets: () => ({ top: 47, bottom: 0, left: 0, right: 0 }) }));

import { PROFILE_HEADER_BUTTON_CLEARANCE, ProfileHeaderButton, useHeaderScrollVisibility } from "../ProfileHeaderButton";

function scrollTo(onScroll: (e: never) => void, y: number) {
  onScroll({ nativeEvent: { contentOffset: { y } } } as never);
}

describe("ProfileHeaderButton band", () => {
  it("tells when the content has left the top", () => {
    const { result } = renderHook(() => useHeaderScrollVisibility());
    const value = () => (result.current.scrolled as unknown as { __getValue: () => number }).__getValue();
    expect(value()).toBe(0);
    act(() => scrollTo(result.current.onScroll, 120));
    expect(value()).toBe(1);
    act(() => scrollTo(result.current.onScroll, 0));
    expect(value()).toBe(0);
  });

  it("covers the status bar, and puts a band the height of the button row behind it", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const { getByTestId, unmount } = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <ProfileHeaderButton />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    const height = (testID: string) => Object.assign({}, ...[getByTestId(testID).props.style].flat(3).filter(Boolean)).height;
    expect(height("status-bar-scrim")).toBe(47);
    expect(height("profile-header-band")).toBe(47 + PROFILE_HEADER_BUTTON_CLEARANCE);
    unmount();
    client.clear();
  });
});
