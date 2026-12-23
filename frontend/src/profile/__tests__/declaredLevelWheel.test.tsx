// GYM-232: the declared level is chosen on a wheel, the current level preselected. Turning the
// wheel sends nothing; Valider saves once, Annuler keeps the saved level.
import React from "react";
import { act, fireEvent, render, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { UserProfile } from "@/services/userService";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-haptics", () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: {} }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
// The native wheel replaced by a plain view that keeps its props, and its items as texts.
jest.mock("@react-native-picker/picker", () => {
  const { Text, View } = jest.requireActual("react-native");
  const Picker = ({ children, ...props }: { children: React.ReactNode }) => <View {...props}>{children}</View>;
  Picker.Item = ({ label }: { label: string }) => <Text>{label}</Text>;
  return { Picker };
});
jest.mock("@/services/userService", () => ({
  userService: { updateProfile: jest.fn(async (input: object) => ({ ...input })) },
}));

import { userService } from "@/services/userService";
import { IdentityTab } from "../tabs/IdentityTab";

const updateProfile = userService.updateProfile as jest.Mock;

const PROFILE: UserProfile = {
  id: "u1",
  email: "alexis@gymio.test",
  displayName: "snvpey",
  firstName: "Alexis",
  lastName: "Hummel",
  birthDate: "2005-04-18",
  sex: "MALE",
  declaredLevel: "INTERMEDIATE",
  calculatedLevel: null,
  latestWeightKg: null,
  latestHeightCm: null,
  avatarUrl: null,
};

function renderTab(profile: UserProfile = PROFILE) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity }, queries: { gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <IdentityTab profile={profile} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

function turnWheel(wheel: ReturnType<ReturnType<typeof renderTab>["getByTestId"]>, value: string) {
  act(() => wheel.props.onValueChange(value, 0));
}

describe("Declared level wheel (GYM-232)", () => {
  beforeEach(() => updateProfile.mockClear());

  it("opens a wheel with the four levels, the current one preselected", () => {
    const { getByTestId } = renderTab();
    fireEvent.press(getByTestId("profile-field-declaredLevel"));
    const wheel = getByTestId("level-wheel");
    expect(wheel.props.selectedValue).toBe("INTERMEDIATE");
    for (const label of [fr.profile.levelUnspecified, fr.profile.levelBeginner, fr.profile.levelIntermediate, fr.profile.levelAdvanced]) {
      expect(within(wheel).getByText(label)).toBeTruthy();
    }
    expect(wheel.props.accessibilityLabel).toBe(fr.profile.declaredLevel);
  });

  it("saves only on Valider, once, and closes the field", async () => {
    const { getByTestId, queryByTestId, getByText } = renderTab();
    fireEvent.press(getByTestId("profile-field-declaredLevel"));
    turnWheel(getByTestId("level-wheel"), "BEGINNER");
    turnWheel(getByTestId("level-wheel"), "ADVANCED");
    await act(async () => {});
    expect(updateProfile).not.toHaveBeenCalled();

    fireEvent.press(getByTestId("level-wheel-confirm"));
    await act(async () => {});
    expect(updateProfile).toHaveBeenCalledTimes(1);
    expect(updateProfile.mock.calls[0][0]).toMatchObject({ declaredLevel: "ADVANCED", displayName: "snvpey" });
    expect(queryByTestId("level-wheel-editor")).toBeNull();
    expect(getByText(fr.profile.levelAdvanced)).toBeTruthy();
  });

  it("Annuler keeps the saved level and sends nothing", async () => {
    const { getByTestId, queryByTestId, getByText } = renderTab();
    fireEvent.press(getByTestId("profile-field-declaredLevel"));
    turnWheel(getByTestId("level-wheel"), "BEGINNER");
    fireEvent.press(getByTestId("level-wheel-cancel"));
    await act(async () => {});
    expect(updateProfile).not.toHaveBeenCalled();
    expect(queryByTestId("level-wheel-editor")).toBeNull();
    expect(getByText(fr.profile.levelIntermediate)).toBeTruthy();
  });

  it("« Non précisé » on the wheel saves no level", async () => {
    const { getByTestId } = renderTab();
    fireEvent.press(getByTestId("profile-field-declaredLevel"));
    turnWheel(getByTestId("level-wheel"), "UNSPECIFIED");
    fireEvent.press(getByTestId("level-wheel-confirm"));
    await act(async () => {});
    expect(updateProfile.mock.calls[0][0]).toMatchObject({ declaredLevel: null });
  });
});
