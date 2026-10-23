// KAN-102: password strength gauge on the registration form.
import React from "react";
import { render } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme/ThemeProvider";
import "@/i18n";
import { computePasswordStrength, PasswordStrengthMeter } from "../PasswordStrengthMeter";

jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

describe("computePasswordStrength", () => {
  it("scores length and character variety from 0 to 4", () => {
    expect(computePasswordStrength("")).toBe(0);
    expect(computePasswordStrength("abc")).toBe(0);
    expect(computePasswordStrength("abcdefgh")).toBe(1);
    expect(computePasswordStrength("abcdefghijkl")).toBe(2);
    expect(computePasswordStrength("Abcdefghijkl")).toBe(3);
    expect(computePasswordStrength("Abcdefghijk1!")).toBe(4);
  });
});

describe("PasswordStrengthMeter", () => {
  it("renders nothing for an empty password", () => {
    const { toJSON } = render(
      <ThemeProvider>
        <PasswordStrengthMeter password="" />
      </ThemeProvider>,
    );
    expect(toJSON()).toBeNull();
  });

  it("shows the translated label of the current level", () => {
    const { getByText } = render(
      <ThemeProvider>
        <PasswordStrengthMeter password="Abcdefghijk1!" />
      </ThemeProvider>,
    );
    expect(getByText("Très fort")).toBeTruthy();
  });
});
