// GYM-238: the Bravo flame turns positive once given.
import React from "react";
import { render } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme/ThemeProvider";

const mockIonicons = jest.fn((_props: Record<string, unknown>) => null);
jest.mock("@expo/vector-icons", () => ({ Ionicons: (props: Record<string, unknown>) => mockIonicons(props) }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

import { lightTheme } from "@/theme/tokens";
import { KudosIcon } from "../KudosIcon";

function lastIcon() {
  return mockIonicons.mock.calls[mockIonicons.mock.calls.length - 1][0];
}

describe("KudosIcon (GYM-238)", () => {
  it("is a neutral outline before, a positive flame once given", () => {
    const screen = render(
      <ThemeProvider>
        <KudosIcon given={false} />
      </ThemeProvider>,
    );
    expect(lastIcon()).toMatchObject({ name: "flame-outline", color: lightTheme.textPrimary });
    screen.rerender(
      <ThemeProvider>
        <KudosIcon given />
      </ThemeProvider>,
    );
    expect(lastIcon()).toMatchObject({ name: "flame", color: lightTheme.positive });
  });
});
