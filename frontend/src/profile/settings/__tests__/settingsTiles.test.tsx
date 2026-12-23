// GYM-239: each row of Réglages has its own colored icon tile, Santé in Apple Health pink.
import React from "react";
import { StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ goBack: jest.fn() }),
}));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/motion/StackPanel", () => ({
  StackPanel: ({ renderRoot }: { renderRoot: (open: () => void) => React.ReactNode }) => renderRoot(() => undefined),
}));
jest.mock("@/components/motion/ThemeSwitch", () => ({ ThemeSwitch: () => null }));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/services/healthKitService", () => ({ isHealthKitPlatform: true }));
jest.mock("@/services/userService", () => ({
  userService: { getProfile: jest.fn(async () => ({ displayName: "Alex", email: "a@b.c", avatarUrl: null, firstName: null, lastName: null })) },
}));
jest.mock("../../ProfileAccountScreen", () => ({ AccountSettings: () => null }));
jest.mock("../../ProfileAppearanceScreen", () => ({ AppearanceSettings: () => null, THEME_PREFERENCE_LABEL_KEYS: { system: "profile.themeSystem", light: "profile.themeLight", dark: "profile.themeDark", beginner: "profile.themeBeginner", custom: "profile.themeCustom" } }));
jest.mock("../../ProfileHealthScreen", () => ({ HealthSettings: () => null }));
jest.mock("../../ProfileLanguageScreen", () => ({ LanguageSettings: () => null }));

import { APPLE_HEALTH_PINK } from "@/theme/fixedColors";
import { ProfileSettingsScreen } from "../ProfileSettingsScreen";

describe("Réglages tiles (GYM-239)", () => {
  it("colors every tile, distinct per row, with Santé in Apple Health pink", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const screen = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <ProfileSettingsScreen />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    const color = (icon: string) => StyleSheet.flatten(screen.getByTestId(`settings-tile-${icon}`).props.style).backgroundColor;
    expect(color("heart-outline")).toBe(APPLE_HEALTH_PINK);
    const colors = ["person-circle-outline", "color-palette-outline", "language-outline"].map(color);
    expect(new Set(colors).size).toBe(3);
  });
});
