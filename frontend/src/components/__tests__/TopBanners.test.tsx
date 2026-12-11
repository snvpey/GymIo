// GYM-163: sign-in is Apple or Google only, so the "confirme ton adresse e-mail" banner is gone and
// TopBanners only shows the session in progress.
import React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("react-native-safe-area-context", () => {
  const { createContext } = jest.requireActual("react");
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaInsetsContext: createContext(null),
  };
});
jest.mock("../WorkoutInProgressBanner", () => {
  const { Text: MockText } = jest.requireActual("react-native");
  return { WorkoutInProgressBanner: () => <MockText>session-banner</MockText> };
});

import { useAuthStore } from "@/auth/useAuthStore";
import { useActiveSessionStore } from "@/sessions/useActiveSessionStore";
import { TopBanners } from "../TopBanners";

function renderBanners() {
  return render(
    <ThemeProvider>
      <TopBanners>
        <Text>tabs</Text>
      </TopBanners>
    </ThemeProvider>,
  );
}

describe("TopBanners", () => {
  beforeEach(() => {
    // An account left unconfirmed by the old e-mail sign-up: the backend may still send false.
    useAuthStore.setState({
      status: "authenticated",
      token: "t",
      user: { id: "u1", email: "a@example.com", displayName: "Alice", emailVerified: false } as never,
    });
    useActiveSessionStore.setState({ sessionId: null, viewing: false });
  });

  it("never asks to confirm the e-mail address", () => {
    const { getByText, queryByText } = renderBanners();

    expect(getByText("tabs")).toBeTruthy();
    expect(queryByText(/Confirme ton adresse/)).toBeNull();
    expect(queryByText("session-banner")).toBeNull();
  });

  it("shows the session in progress", () => {
    useActiveSessionStore.setState({ sessionId: "s1", viewing: false });

    const { getByText } = renderBanners();

    expect(getByText("session-banner")).toBeTruthy();
  });
});
