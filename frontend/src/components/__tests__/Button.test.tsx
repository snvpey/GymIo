// KAN-102: shared Button (used by login, register and most forms).
import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { Button } from "../Button";
import { lightImpact } from "../motion/haptics";

jest.mock("../motion/haptics", () => ({ lightImpact: jest.fn() }));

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

  it("shows the switch loader instead of the label while loading, and ignores taps", () => {
    const { onPress, queryByText, getByTestId } = renderButton({ loading: true });

    expect(queryByText("Se connecter")).toBeNull();
    expect(getByTestId("switch-loader")).toBeTruthy();
    fireEvent.press(getByTestId("switch-loader"));
    expect(onPress).not.toHaveBeenCalled();
  });

  it("gives the main action a light tap, not the secondary ones (GYM-229)", () => {
    (lightImpact as jest.Mock).mockClear();
    const primary = renderButton();
    fireEvent.press(primary.getByText("Se connecter"));
    expect(lightImpact).toHaveBeenCalledTimes(1);
    expect(primary.onPress).toHaveBeenCalledTimes(1);
    primary.unmount();

    const secondary = renderButton({ variant: "secondary" });
    fireEvent.press(secondary.getByText("Se connecter"));
    expect(lightImpact).toHaveBeenCalledTimes(1);
    expect(secondary.onPress).toHaveBeenCalledTimes(1);
  });
});
