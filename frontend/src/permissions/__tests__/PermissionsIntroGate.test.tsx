// GYM-160: the permissions intro shows once, explains each access in one sentence, then lets the
// app through whatever the answer.
import React from "react";
import { Text } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/splash/BrandLoader", () => ({ BrandLoader: () => null }));
jest.mock("@/services/healthKitService", () => ({ isHealthKitPlatform: true }));
jest.mock("@/permissions/permissionsIntro", () => ({
  loadPermissionsIntroState: jest.fn(),
  requestAllPermissions: jest.fn(async () => ({ done: true })),
  skipPermissionsIntro: jest.fn(async () => ({ done: true })),
}));

import { loadPermissionsIntroState, requestAllPermissions, skipPermissionsIntro } from "@/permissions/permissionsIntro";
import { PermissionsIntroGate } from "../PermissionsIntroGate";
import { APPLE_HEALTH_PINK } from "@/theme/fixedColors";

const load = jest.mocked(loadPermissionsIntroState);

function renderGate() {
  return render(
    <ThemeProvider>
      <PermissionsIntroGate>
        <Text>App</Text>
      </PermissionsIntroGate>
    </ThemeProvider>,
  );
}

describe("PermissionsIntroGate", () => {
  beforeEach(() => jest.clearAllMocks());

  it("explains Health, Photos and Camera, then asks and opens the app", async () => {
    load.mockResolvedValue({ done: false, health: "skipped", photos: "skipped", camera: "skipped" });
    const { findByTestId, getByText, findByText } = renderGate();

    await findByTestId("permissions-intro");
    expect(getByText("Apple Santé")).toBeTruthy();
    expect(getByText("Photos")).toBeTruthy();
    expect(getByText("Appareil photo")).toBeTruthy();

    fireEvent.press(getByText("Continuer"));
    expect(await findByText("App")).toBeTruthy();
    expect(requestAllPermissions).toHaveBeenCalledTimes(1);
  });

  it("lets the user go on without asking anything", async () => {
    load.mockResolvedValue({ done: false, health: "skipped", photos: "skipped", camera: "skipped" });
    const { findByText } = renderGate();

    fireEvent.press(await findByText("Plus tard"));
    expect(await findByText("App")).toBeTruthy();
    expect(skipPermissionsIntro).toHaveBeenCalledTimes(1);
    expect(requestAllPermissions).not.toHaveBeenCalled();
  });

  it("goes straight to the app once answered", async () => {
    load.mockResolvedValue({ done: true, health: "asked", photos: "granted", camera: "denied" });
    const { findByText, queryByTestId } = renderGate();

    expect(await findByText("App")).toBeTruthy();
    await waitFor(() => expect(queryByTestId("permissions-intro")).toBeNull());
  });

  it("draws each access on its own colored tile, Santé in Apple Health pink (GYM-239)", async () => {
    load.mockResolvedValue({ done: false, health: "skipped", photos: "skipped", camera: "skipped" });
    const screen = renderGate();
    const color = async (key: string) => {
      const tile = await screen.findByTestId(`permission-tile-${key}`);
      const style = Array.isArray(tile.props.style) ? Object.assign({}, ...tile.props.style) : tile.props.style;
      return style.backgroundColor;
    };
    expect(await color("health")).toBe(APPLE_HEALTH_PINK);
    expect(await color("photos")).not.toBe(await color("camera"));
  });
});
