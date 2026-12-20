// GYM-193: the custom theme is tried on the real Home screen. The colors apply live while the
// preview is open, but are only saved with "Appliquer"; "Annuler" puts the previous theme back.
import React from "react";
import { Pressable, Text } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import "@/i18n";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/navigation/navigationRef", () => ({ navigateToTab: jest.fn() }));
jest.mock("react-native-safe-area-context", () => {
  const { createContext } = jest.requireActual("react");
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaInsetsContext: createContext(null),
  };
});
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
import { navigateToTab } from "@/navigation/navigationRef";
import { ThemeProvider, useTheme } from "@/theme/ThemeProvider";
import { ThemePreviewPanel } from "../ThemePreviewPanel";

const store = (secureStorage as unknown as { __store: Map<string, string> }).__store;

/** Starts a preview like the "Voir sur l'accueil" button, and prints the colors in use. */
function Probe() {
  const { tokens, preference, setPreviewColors } = useTheme();
  return (
    <Pressable onPress={() => setPreviewColors({ background: "#000000", accent: "#B6FF3B" })}>
      <Text>{`${preference}|${tokens.background}`}</Text>
    </Pressable>
  );
}

function renderPreview() {
  return render(
    <ThemeProvider>
      <Probe />
      <ThemePreviewPanel />
    </ThemeProvider>,
  );
}

describe("ThemePreviewPanel", () => {
  beforeEach(() => {
    store.clear();
    jest.clearAllMocks();
  });

  it("is hidden until a preview starts", async () => {
    const { queryByTestId, getByText } = renderPreview();
    await act(async () => {});
    expect(queryByTestId("theme-preview-panel")).toBeNull();
    fireEvent.press(getByText(/^automatic\|/));
    expect(queryByTestId("theme-preview-panel")).toBeTruthy();
  });

  it("recolors the app live without saving, and saves only on Appliquer", async () => {
    const { getByText, getByTestId, queryByTestId } = renderPreview();
    await act(async () => {});
    fireEvent.press(getByText(/^automatic\|/));
    fireEvent.press(getByTestId("preview-background-#0B1426"));
    expect(getByText("automatic|#0B1426")).toBeTruthy();
    expect(store.has("gymio.theme.custom")).toBe(false);

    fireEvent.press(getByText("Appliquer"));
    expect(getByText("custom|#0B1426")).toBeTruthy();
    expect(JSON.parse(store.get("gymio.theme.custom") as string)).toEqual({ background: "#0B1426", accent: "#B6FF3B" });
    expect(queryByTestId("theme-preview-panel")).toBeNull();
    expect(navigateToTab).toHaveBeenCalledWith("Settings");
  });

  it("puts the previous theme back on Annuler", async () => {
    const { getByText, getByTestId } = renderPreview();
    await act(async () => {});
    const before = getByText(/^automatic\|/).props.children as string;
    fireEvent.press(getByText(/^automatic\|/));
    fireEvent.press(getByTestId("preview-background-#F2F2F7"));
    fireEvent.press(getByText("Annuler"));
    expect(getByText(before)).toBeTruthy();
    expect(store.has("gymio.theme.custom")).toBe(false);
    expect(navigateToTab).toHaveBeenCalledWith("Settings");
  });
});
