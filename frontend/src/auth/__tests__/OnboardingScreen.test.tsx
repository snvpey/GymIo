// GYM-161: the onboarding after an Apple or Google sign-up resumes where the user stopped and is
// prefilled with what Apple or Google gave.
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/utils/secureStorage", () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => void store.set(key, value)),
      removeItem: jest.fn(async (key: string) => void store.delete(key)),
      __store: store,
    },
  };
});
jest.mock("@/services/userService", () => ({
  userService: {
    getProfile: jest.fn(async () => ({ firstName: "Alice", lastName: "Martin" })),
    updateSessionGoals: jest.fn(async (goals: object) => goals),
  },
}));
jest.mock("@/services/authService", () => ({
  authService: { checkDisplayNameAvailability: jest.fn(async () => ({ available: true })) },
}));
jest.mock("@/splash/BrandLoader", () => ({ BrandLoader: () => null }));
jest.mock("@/services/socialService", () => ({
  socialService: {
    getSettings: jest.fn(async () => ({
      publicProfile: true,
      showSessions: true,
      showRecords: true,
      showMuscles: true,
      shareSessionsByDefault: true,
      defaultPostVisibility: "PUBLIC",
    })),
    updateSettings: jest.fn(async (settings: object) => settings),
  },
}));

import { secureStorage } from "@/utils/secureStorage";
import { userService } from "@/services/userService";
import { socialService } from "@/services/socialService";
import fr from "@/i18n/fr-FR";
import { useAuthStore } from "../useAuthStore";
import { OnboardingScreen } from "../OnboardingScreen";

const storage = (secureStorage as unknown as { __store: Map<string, string> }).__store;

function renderScreen() {
  return render(
    <ThemeProvider>
      <OnboardingScreen />
    </ThemeProvider>,
  );
}

describe("OnboardingScreen", () => {
  beforeEach(() => {
    storage.clear();
    (userService.updateSessionGoals as jest.Mock).mockClear();
    (socialService.updateSettings as jest.Mock).mockClear();
    useAuthStore.setState({
      status: "authenticated",
      token: "t",
      user: { id: "u1", email: "alice@example.com", displayName: "alice42", profileComplete: false },
    });
  });

  it("starts on the user name, prefilled with the name generated at sign-up", async () => {
    const { findByText, getByDisplayValue } = renderScreen();

    expect(await findByText("Bienvenue sur GymIo")).toBeTruthy();
    expect(getByDisplayValue("alice42")).toBeTruthy();
  });

  it("reopens on the step where the user left", async () => {
    storage.set("gymio.onboarding.u1", JSON.stringify({ step: 4, form: { displayName: "alice" } }));

    const { findByText } = renderScreen();

    expect(await findByText("Quel est ton niveau ?")).toBeTruthy();
    expect(await findByText("Continuer")).toBeTruthy();
  });

  it("ends on the optional goals, with Passer (GYM-212)", async () => {
    const completeOnboarding = jest.fn(async () => undefined);
    useAuthStore.setState({ completeOnboarding } as never);
    storage.set("gymio.onboarding.u1", JSON.stringify({ step: 6, form: { displayName: "alice" } }));

    const { findByText, getByTestId } = renderScreen();

    expect(await findByText("Tes objectifs")).toBeTruthy();
    expect(await findByText("Finaliser l’inscription")).toBeTruthy();
    expect(getByTestId("goal-value-sessionsPerWeek").props.children).toBe("Aucun");

    fireEvent.press(getByTestId("goal-plus-sessionsPerWeek"));
    expect(getByTestId("goal-value-sessionsPerWeek").props.children).toBe("3 séances");

    fireEvent.press(getByTestId("onboarding-skip-goals"));
    await waitFor(() => expect(completeOnboarding).toHaveBeenCalledTimes(1));
    expect(userService.updateSessionGoals).not.toHaveBeenCalled();
  });

  it("saves the goals set before finishing (GYM-212)", async () => {
    const completeOnboarding = jest.fn(async () => undefined);
    useAuthStore.setState({ completeOnboarding } as never);
    storage.set("gymio.onboarding.u1", JSON.stringify({ step: 6, form: { displayName: "alice" } }));

    const { findByText, getByTestId } = renderScreen();
    await findByText("Tes objectifs");
    fireEvent.press(getByTestId("goal-plus-sessionsPerMonth"));
    fireEvent.press(getByTestId("goal-plus-sessionsPerMonth"));
    fireEvent.press(await findByText("Finaliser l’inscription"));

    await waitFor(() => expect(completeOnboarding).toHaveBeenCalledTimes(1));
    expect(userService.updateSessionGoals).toHaveBeenCalledWith({ sessionsPerWeek: null, sessionsPerMonth: 13, sessionsPerYear: null });
  });

  it("prefills the first and last name returned by Apple or Google, and saves the step", async () => {
    const { findByText, getByText, findByDisplayValue } = renderScreen();
    await findByText("Bienvenue sur GymIo");

    fireEvent.press(getByText("Continuer"));

    expect(await findByDisplayValue("Alice")).toBeTruthy();
    expect(await findByDisplayValue("Martin")).toBeTruthy();
    await waitFor(() => expect(JSON.parse(storage.get("gymio.onboarding.u1") ?? "{}")).toMatchObject({ step: 1 }));
  });

  it("asks « Ton profil est public » with the switch on, and keeps the account public (GYM-231)", async () => {
    const completeOnboarding = jest.fn(async () => undefined);
    useAuthStore.setState({ completeOnboarding } as never);
    storage.set("gymio.onboarding.u1", JSON.stringify({ step: 5, form: { displayName: "alice" } }));

    const { findByText, getByTestId } = renderScreen();
    expect(await findByText(fr.auth.registerStepPublicTitle)).toBeTruthy();
    expect(getByTestId("onboarding-public-profile").props.accessibilityState).toMatchObject({ checked: true });
    expect(getByTestId("onboarding-public-explanation").props.children).toBe(fr.auth.registerStepPublicOn);
    expect(getByTestId("onboarding-public-where").props.children).toBe(fr.auth.registerStepPublicWhere);

    fireEvent.press(await findByText("Continuer"));
    expect(await findByText("Tes objectifs")).toBeTruthy();
    fireEvent.press(getByTestId("onboarding-skip-goals"));
    await waitFor(() => expect(completeOnboarding).toHaveBeenCalledTimes(1));
    expect(socialService.updateSettings).not.toHaveBeenCalled();
  });

  it("makes the account private before the end when the switch is turned off (GYM-231)", async () => {
    const completeOnboarding = jest.fn(async () => undefined);
    useAuthStore.setState({ completeOnboarding } as never);
    storage.set("gymio.onboarding.u1", JSON.stringify({ step: 5, form: { displayName: "alice" } }));

    const { findByText, getByTestId } = renderScreen();
    await findByText(fr.auth.registerStepPublicTitle);
    fireEvent.press(getByTestId("onboarding-public-profile"));
    expect(getByTestId("onboarding-public-explanation").props.children).toBe(fr.auth.registerStepPublicOff);

    fireEvent.press(await findByText("Continuer"));
    fireEvent.press(await findByText("Finaliser l’inscription"));
    await waitFor(() => expect(completeOnboarding).toHaveBeenCalledTimes(1));
    expect(socialService.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ publicProfile: false, showSessions: true }));
  });
});
