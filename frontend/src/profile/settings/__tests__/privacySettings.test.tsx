// GYM-231: every privacy setting of the account lives in Réglages, Confidentialité, and nowhere
// else: not in the profile tabs anymore, not in the Compte page.
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

const mockNavigate = jest.fn();
const mockOpen = jest.fn();
let mockPages: Record<string, { title: string; render: () => React.ReactNode }> = {};
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ goBack: jest.fn(), navigate: mockNavigate }),
}));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/motion/StackPanel", () => ({
  StackPanel: ({
    renderRoot,
    pages,
  }: {
    renderRoot: (open: (key: string) => void) => React.ReactNode;
    pages: Record<string, { title: string; render: () => React.ReactNode }>;
  }) => {
    mockPages = pages;
    return renderRoot(mockOpen);
  },
}));
jest.mock("@/components/motion/ThemeSwitch", () => ({ ThemeSwitch: () => null }));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true, isReducedMotion: () => true }));
jest.mock("@/services/healthKitService", () => ({ isHealthKitPlatform: false }));
jest.mock("@/services/userService", () => ({
  userService: {
    getProfile: jest.fn(async () => ({ displayName: "Alex", email: "a@b.c", avatarUrl: null, firstName: null, lastName: null })),
    deleteAllBodyMeasurements: jest.fn(),
  },
}));
jest.mock("@/services/privacyService", () => ({
  BODY_DATA_CONSENT: "BODY_DATA",
  privacyService: { getConsents: jest.fn(async () => []), updateConsent: jest.fn(), exportData: jest.fn(), deleteAccount: jest.fn() },
}));
jest.mock("@/services/socialService", () => ({
  ...jest.requireActual("@/services/socialService"),
  socialService: {
    getSettings: jest.fn(async () => ({
      publicProfile: true,
      showSessions: true,
      showRecords: true,
      showMuscles: true,
      shareSessionsByDefault: true,
      defaultPostVisibility: "PUBLIC",
    })),
    updateSettings: jest.fn(async (settings: object) => settings),
  },
}));
jest.mock("../../tabs/PhysicalConstraintsCard", () => ({ PhysicalConstraintsCard: () => null }));
jest.mock("../../AccountVerificationCard", () => ({ AccountVerificationRows: () => null }));

import { socialService } from "@/services/socialService";
import { ProfileSettingsScreen } from "../ProfileSettingsScreen";
import { PrivacySettings } from "../PrivacySettings";
import { AccountSettings } from "../../ProfileAccountScreen";
import { PROFILE_TABS } from "../../ProfileHomeScreen";

function renderWith(element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>{element}</ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("Réglages, Confidentialité (GYM-231)", () => {
  it("is one row of Réglages that opens the Confidentialité page", () => {
    const screen = renderWith(<ProfileSettingsScreen />);
    fireEvent.press(screen.getByLabelText(fr.profile.menuPrivacy));
    expect(mockOpen).toHaveBeenCalledWith("privacy", expect.anything());
    expect(mockPages.privacy.title).toBe(fr.profile.menuPrivacy);
  });

  it("groups the public profile, sharing, post visibility, blocked accounts, consents and my data", async () => {
    const screen = renderWith(<PrivacySettings />);

    expect(await screen.findByTestId("privacy-settings-screen")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("public-profile-switch").props.accessibilityState).toMatchObject({ checked: true }));
    expect(screen.getByTestId("public-profile-showSessions")).toBeTruthy();
    expect(screen.getByText(fr.social.showSessionsNote)).toBeTruthy();
    expect(screen.getByText(fr.social.showRecordsNote)).toBeTruthy();
    expect(screen.getByText(fr.social.showMusclesNote)).toBeTruthy();
    expect(screen.getByTestId("public-profile-shareSessionsByDefault")).toBeTruthy();
    expect(screen.getByTestId("public-profile-post-visibility")).toBeTruthy();
    expect(screen.getByText(fr.privacy.consentsTitle)).toBeTruthy();
    expect(screen.getByText(fr.privacy.exportTitle)).toBeTruthy();
    expect(screen.getByTestId("delete-account-section")).toBeTruthy();

    fireEvent.press(screen.getByTestId("public-profile-blocked"));
    expect(mockNavigate).toHaveBeenCalledWith("SocialConnections", { initialTab: "blocked" });
  });

  it("changes the visibility of new posts", async () => {
    const screen = renderWith(<PrivacySettings />);
    await waitFor(() => expect(screen.getByTestId("public-profile-switch").props.accessibilityState).toMatchObject({ checked: true }));

    fireEvent.press(screen.getByText(fr.posts.visibilityFollowers));
    await waitFor(() => expect(socialService.updateSettings).toHaveBeenCalled());
    expect((socialService.updateSettings as jest.Mock).mock.calls[0][0]).toMatchObject({
      publicProfile: true,
      defaultPostVisibility: "FOLLOWERS",
    });
  });

  it("is not in the profile tabs nor in the Compte page anymore", async () => {
    expect(PROFILE_TABS.map((tab) => tab.key)).toEqual(["measurements", "identity"]);

    const account = renderWith(<AccountSettings />);
    expect(await account.findByTestId("logout-button")).toBeTruthy();
    expect(account.queryByText(fr.profile.deleteAccount)).toBeNull();
    expect(account.queryByTestId("delete-account-section")).toBeNull();
  });
});
