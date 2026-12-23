// GYM-239: the small links and icon buttons keep a 44 pt touch target (Apple HIG).
import React from "react";
import { StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-haptics", () => ({}));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

import { SettingsLink } from "../SettingsLink";
import { IconButton } from "../Button";
import { RegisterStepFooter } from "@/auth/AuthUI";

function flat(style: unknown) {
  return StyleSheet.flatten(typeof style === "function" ? style({ pressed: false }) : style) ?? {};
}

function inTheme(node: React.ReactElement) {
  return render(<ThemeProvider>{node}</ThemeProvider>);
}

describe("44 pt touch targets (GYM-239)", () => {
  it("SettingsLink", () => {
    const screen = inTheme(<SettingsLink testID="link" />);
    expect(flat(screen.getByTestId("link").props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it("IconButton", () => {
    const screen = inTheme(<IconButton symbol="+" onPress={jest.fn()} />);
    const button = screen.UNSAFE_getByProps({ symbol: "+" }).children[0] as { props: { style: unknown } };
    const style = flat(button.props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
    expect(style.minWidth).toBeGreaterThanOrEqual(44);
  });

  it("the secondary link of the sign-up footer", () => {
    const screen = inTheme(
      <RegisterStepFooter step={0} totalSteps={3} primaryLabel="Continuer" onPrimaryPress={jest.fn()} secondaryLabel="Passer" onSecondaryPress={jest.fn()} />,
    );
    const link = screen.getByText("Passer").parent?.parent as { props: { style: unknown } };
    expect(flat(link.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });
});
