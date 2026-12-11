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
