// GYM-236: the builder's numbers are chosen with − and +, always inside their range.
import React, { useState } from "react";
import { fireEvent, render } from "@testing-library/react-native";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

import { Stepper } from "../Stepper";

function Harness({ initial }: { initial: number }) {
  const [value, setValue] = useState(initial);
  return <Stepper testID="s" value={value} onChange={setValue} min={1} max={7} accessibilityLabel="Séances par semaine" />;
}

function renderStepper(initial: number) {
  return render(
    <ThemeProvider>
      <Harness initial={initial} />
    </ThemeProvider>,
  );
}

describe("Stepper (GYM-236)", () => {
  it("goes up and down by one step", () => {
    const screen = renderStepper(3);
    fireEvent.press(screen.getByTestId("s-increase"));
    expect(screen.getByTestId("s-value").props.children).toBe("4");
    fireEvent.press(screen.getByTestId("s-decrease"));
    fireEvent.press(screen.getByTestId("s-decrease"));
    expect(screen.getByTestId("s-value").props.children).toBe("2");
  });

  it("stops at its bounds", () => {
    const screen = renderStepper(7);
    expect(screen.getByTestId("s-increase").props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(screen.getByTestId("s-increase"));
    expect(screen.getByTestId("s-value").props.children).toBe("7");
  });

  it("answers the VoiceOver adjust actions", () => {
    const screen = renderStepper(1);
    fireEvent(screen.getByTestId("s"), "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    expect(screen.getByTestId("s-value").props.children).toBe("1");
    fireEvent(screen.getByTestId("s"), "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    expect(screen.getByTestId("s-value").props.children).toBe("2");
  });
});
