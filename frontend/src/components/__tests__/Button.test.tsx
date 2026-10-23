// KAN-102: shared Button (used by login, register and most forms).
import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { Button } from "../Button";

jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

function renderButton(props: Partial<React.ComponentProps<typeof Button>> = {}) {
  const onPress = jest.fn();
  const utils = render(
    <ThemeProvider>
      <Button label="Se connecter" onPress={onPress} {...props} />
    </ThemeProvider>,
  );
  return { onPress, ...utils };
}

describe("Button", () => {
  it("calls onPress when tapped", () => {
    const { onPress, getByText } = renderButton();

    fireEvent.press(getByText("Se connecter"));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("ignores taps while disabled", () => {
    const { onPress, getByText } = renderButton({ disabled: true });

    fireEvent.press(getByText("Se connecter"));

    expect(onPress).not.toHaveBeenCalled();
  });

  it("shows a spinner instead of the label while loading, and ignores taps", () => {
    const { onPress, queryByText, UNSAFE_getByType } = renderButton({ loading: true });
    const { ActivityIndicator } = jest.requireActual("react-native");

    expect(queryByText("Se connecter")).toBeNull();
    expect(UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
    fireEvent.press(UNSAFE_getByType(ActivityIndicator));
    expect(onPress).not.toHaveBeenCalled();
  });
});
