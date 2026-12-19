// GYM-156: picking Débutant applies right away (no restart) and is saved for the next launch.
import React from "react";
import { Pressable, Text } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

jest.mock("@/utils/secureStorage", () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => void store.set(key, value)),
      __store: store,
    },
  };
});

import { secureStorage } from "@/utils/secureStorage";
import { ThemeProvider, useTheme } from "../ThemeProvider";
import { beginnerTheme } from "../tokens";

const store = (secureStorage as unknown as { __store: Map<string, string> }).__store;

function Probe() {
  const { tokens, mode, preference, setPreference } = useTheme();
  return (
    <Pressable onPress={() => setPreference("beginner")}>
      <Text>{`${preference}|${mode}|${tokens.accent}`}</Text>
    </Pressable>
  );
}

describe("ThemeProvider", () => {
  beforeEach(() => store.clear());

  it("switches to Débutant live and saves it", async () => {
    const { getByText, findByText } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    await act(async () => {});
    fireEvent.press(getByText(/^automatic\|/));
    expect(await findByText(`beginner|dark|${beginnerTheme.accent}`)).toBeTruthy();
    expect(store.get("gymio.theme.preference")).toBe("beginner");
  });

  it("restores Débutant on the next launch", async () => {
    store.set("gymio.theme.preference", "beginner");
    const { findByText } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    await waitFor(async () => expect(await findByText(`beginner|dark|${beginnerTheme.accent}`)).toBeTruthy());
  });
});

// GYM-181: a custom theme from two colors, applied live and kept for the next launch.
function CustomProbe() {
  const { tokens, mode, preference, setCustomColors } = useTheme();
  return (
    <Pressable onPress={() => setCustomColors({ background: "#F2F2F7", accent: "#4A9EFF" })}>
      <Text>{`${preference}|${mode}|${tokens.background}`}</Text>
    </Pressable>
  );
}

describe("ThemeProvider custom theme (GYM-181)", () => {
  beforeEach(() => store.clear());

  it("switches to the custom colors, light mode for a light background, and saves them", async () => {
    const { getByText, findByText } = render(
      <ThemeProvider>
        <CustomProbe />
      </ThemeProvider>,
    );
    await act(async () => {});
    fireEvent.press(getByText(/^automatic\|/));
    expect(await findByText("custom|light|#F2F2F7")).toBeTruthy();
    expect(store.get("gymio.theme.preference")).toBe("custom");
    expect(JSON.parse(store.get("gymio.theme.custom") as string)).toEqual({ background: "#F2F2F7", accent: "#4A9EFF" });
  });

  it("restores the custom colors on the next launch and ignores an unreadable value", async () => {
    store.set("gymio.theme.preference", "custom");
    store.set("gymio.theme.custom", JSON.stringify({ background: "#0B1426", accent: "#FF9F0A" }));
    const first = render(
      <ThemeProvider>
        <CustomProbe />
      </ThemeProvider>,
    );
    expect(await first.findByText("custom|dark|#0B1426")).toBeTruthy();
    first.unmount();

    store.set("gymio.theme.custom", "not json");
    const second = render(
      <ThemeProvider>
        <CustomProbe />
      </ThemeProvider>,
    );
    // Falls back on the default custom colors (black background).
    expect(await second.findByText("custom|dark|#000000")).toBeTruthy();
  });
});
